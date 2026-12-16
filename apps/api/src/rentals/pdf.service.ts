import { Injectable, type OnModuleDestroy, ServiceUnavailableException } from "@nestjs/common";
import * as fs from "node:fs";
import * as path from "node:path";
import type { Browser } from "playwright-core";
import { type ReportDocument, reportHtml } from "../documents/report.html";
import { rentalQuotationHtml, type RentalQuotationDocument } from "../documents/rental-quotation.html";

/**
 * The renderer is the chromium-headless-shell that `pnpm run pdf:browser` downloads into
 * node_modules, so no system Chrome is needed. The variable must be set before
 * playwright-core is first loaded, because it reads it once at import.
 */
const loadPlaywright = () => {
  process.env.PLAYWRIGHT_BROWSERS_PATH ??= "0";
  return import("playwright-core");
};

/** Bundled Thai font, resolved from both src (dev) and dist (build) layouts. */
const FONT_PATH = [path.join(__dirname, "../../.."), path.join(__dirname, "../..")]
  .map((root) => path.join(root, "assets", "fonts", "NotoSansThai.ttf"))
  .find((file) => fs.existsSync(file)) ?? "";

let fontDataUri: string | null = null;
const fontCss = (): string => {
  if (!fontDataUri) {
    const bytes = fs.readFileSync(FONT_PATH);
    fontDataUri = `data:font/ttf;base64,${bytes.toString("base64")}`;
  }
  return `@font-face { font-family: "Noto Sans Thai"; src: url("${fontDataUri}") format("truetype"); }`;
};

/** True when the error means the headless Chrome process died (crash/kill). */
const isBrowserDeadError = (error: unknown): boolean => {
  const message = error instanceof Error ? error.message : String(error);
  return /has been closed|browser has disconnected|target closed|connection closed/i.test(
    message,
  );
};

/** The template only needs these two hosts; everything else is blocked. */
const FONT_HOSTS = new Set(["fonts.googleapis.com", "fonts.gstatic.com"]);

const mayLoad = (address: string) => {
  const url = new URL(address);
  return url.protocol === "data:" || (url.protocol === "https:" && FONT_HOSTS.has(url.hostname));
};

@Injectable()
export class PdfService implements OnModuleDestroy {
  private browserPromise: Promise<Browser> | null = null;
  private activeRenders = 0;

  private async launch(): Promise<Browser> {
    const { chromium } = await loadPlaywright();
    const browser = await chromium
      .launch({
        handleSIGINT: false,
        handleSIGTERM: false,
        handleSIGHUP: false,
        args: ["--disable-dev-shm-usage", "--font-render-hinting=none"],
      })
      .catch((error: unknown) => {
        console.error("Failed to start chromium-headless-shell for PDF", error);
        throw new ServiceUnavailableException("เปิดตัวสร้าง PDF ไม่สำเร็จ กรุณารัน pnpm --filter @rentflow/api pdf:browser");
      });
    // A crashed renderer must not be reused by the next request.
    browser.on("disconnected", () => {
      this.browserPromise = null;
    });
    return browser;
  }

  private async browser(): Promise<Browser> {
    if (!this.browserPromise) {
      this.browserPromise = this.launch().catch((error: unknown) => {
        this.browserPromise = null;
        throw error;
      });
    }
    return this.browserPromise;
  }

  async render(document: RentalQuotationDocument | ReportDocument): Promise<Buffer> {
    const html = "columns" in document ? reportHtml(document, fontCss()) : rentalQuotationHtml(document, fontCss());
    if (this.activeRenders >= 2) {
      throw new ServiceUnavailableException("กำลังสร้างเอกสารหลายรายการ กรุณาลองใหม่");
    }
    this.activeRenders++;
    try {
      return await this.renderWithBrowser(html);
    } catch (error) {
      if (!isBrowserDeadError(error)) throw error;
      // Reconnect once when the renderer has stopped.
      await this.resetBrowser();
      return await this.renderWithBrowser(html);
    } finally {
      this.activeRenders--;
    }
  }

  private async renderWithBrowser(html: string): Promise<Buffer> {
    const browser = await this.browser();
    const page = await browser.newPage();
    try {
      await page.route("**/*", (route) => (mayLoad(route.request().url()) ? route.continue() : route.abort()));
      await page.setContent(html, { waitUntil: "load", timeout: 30_000 });
      // Row heights depend on the loaded fonts, so measure only after they are ready.
      await page.evaluate(`document.fonts.load("400 11px 'Google Sans'", "ก").catch(() => undefined)
        .then(() => document.fonts.ready).then(() => globalThis.paginate())`);
      const pdf = await page.pdf({ preferCSSPageSize: true, printBackground: true });
      return Buffer.from(pdf);
    } finally {
      await page.close().catch(() => undefined);
    }
  }

  onModuleDestroy() {
    return this.resetBrowser();
  }

  private async resetBrowser(): Promise<void> {
    const pending = this.browserPromise;
    this.browserPromise = null;
    if (!pending) return;
    const browser = await pending.catch(() => null);
    // Playwright kills the process itself when close() cannot reach it.
    await browser?.close().catch(() => undefined);
  }
}
