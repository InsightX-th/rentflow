import { Injectable, type OnModuleDestroy, ServiceUnavailableException } from "@nestjs/common";
import * as fs from "node:fs";
import * as path from "node:path";
import puppeteer, { type Browser } from "puppeteer-core";
import { type ReportDocument, reportHtml } from "../documents/report.html";
import { rentalQuotationHtml, type RentalQuotationDocument } from "../documents/rental-quotation.html";

/** Chrome/Chromium executables to try, in order. Override with CHROME_PATH. */
const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser",
].filter((value): value is string => Boolean(value));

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
  return /connection closed|browser has disconnected|target closed|session closed|not running/i.test(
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
    const executablePath = CHROME_CANDIDATES.find((candidate) => fs.existsSync(candidate));
    if (!executablePath) {
      throw new ServiceUnavailableException("ไม่พบ Chrome/Chromium บนเครื่องสำหรับสร้าง PDF");
    }
    return puppeteer.launch({
      executablePath,
      headless: true,
      handleSIGINT: false,
      handleSIGTERM: false,
      handleSIGHUP: false,
      dumpio: process.env.PDF_DEBUG === "true",
      args: ["--disable-dev-shm-usage", "--font-render-hinting=none"],
    });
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
      await page.setRequestInterception(true);
      page.on("request", (request) => {
        const operation = mayLoad(request.url()) ? request.continue() : request.abort();
        void operation.catch(() => undefined);
      });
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
    if (!browser) return;
    const child = browser.process();
    const timeout = setTimeout(() => {
      if (child?.exitCode === null) child.kill();
    }, 2_000);
    try {
      await browser.close();
    } catch {
      if (child?.exitCode === null) child.kill();
    } finally {
      clearTimeout(timeout);
    }
  }
}
