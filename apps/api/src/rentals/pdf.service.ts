import { Injectable, type OnModuleDestroy, ServiceUnavailableException } from "@nestjs/common";
import * as fs from "node:fs";
import * as path from "node:path";
import puppeteer, { type Browser } from "puppeteer-core";

/** Chrome/Chromium executables to try, in order. Override with CHROME_PATH. */
const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser",
].filter((value): value is string => Boolean(value));

/** Bundled Thai font, resolved from both src (dev) and dist (build) layouts. */
const FONT_PATH = path.join(__dirname, "..", "..", "..", "assets", "fonts", "NotoSansThai.ttf");

let fontDataUri: string | null = null;
const fontCss = (): string => {
  if (!fontDataUri) {
    const bytes = fs.readFileSync(FONT_PATH);
    fontDataUri = `data:font/ttf;base64,${bytes.toString("base64")}`;
  }
  return `@font-face { font-family: "Noto Sans Thai"; src: url("${fontDataUri}") format("truetype"); }`;
};

const esc = (value: unknown): string => {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
};

const thaiDate = (value: Date | string | null | undefined): string => {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  return new Intl.DateTimeFormat("th-TH", { dateStyle: "long" }).format(date);
};

const money = (value: unknown): string => {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return "-";
  return amount.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
};

/** True when the error means the headless Chrome process died (crash/kill). */
const isBrowserDeadError = (error: unknown): boolean => {
  const message = error instanceof Error ? error.message : String(error);
  return /connection closed|browser has disconnected|target closed|session closed|not running/i.test(
    message,
  );
};

const QUOTATION_STATUS_TH: Record<string, string> = {
  DRAFT: "ฉบับร่าง",
  SENT: "ส่งแล้ว",
  ACCEPTED: "ยอมรับแล้ว",
  REJECTED: "ปฏิเสธ",
  EXPIRED: "หมดอายุ",
};

const CONTRACT_STATUS_TH: Record<string, string> = {
  DRAFT: "ฉบับร่าง",
  ACTIVE: "กำลังใช้งาน",
  COMPLETED: "เสร็จสิ้น",
  TERMINATED: "สิ้นสุดสัญญา",
};

const renderItems = (items: unknown): string => {
  if (items == null) return "";
  const list = Array.isArray(items)
    ? items
    : items && typeof items === "object" && Array.isArray((items as { items?: unknown }).items)
      ? (items as { items: unknown[] }).items
      : null;
  if (!list) {
    return `<pre class="json">${esc(JSON.stringify(items, null, 2))}</pre>`;
  }
  const rows = list
    .map((raw, index) => {
      const item = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
      const description = item.description ?? item.name ?? item.item ?? item.title ?? "-";
      const qty = item.qty ?? item.quantity ?? "";
      const unitPrice = item.unitPrice ?? item.price ?? item.rate ?? "";
      const amount =
        item.amount ??
        (qty !== "" && unitPrice !== "" && Number.isFinite(Number(qty) * Number(unitPrice))
          ? Number(qty) * Number(unitPrice)
          : "");
      return `<tr><td>${index + 1}</td><td>${esc(description)}</td><td class="num">${esc(qty) || "-"}</td><td class="num">${unitPrice === "" ? "-" : money(unitPrice)}</td><td class="num">${amount === "" ? "-" : money(amount)}</td></tr>`;
    })
    .join("");
  return `<table class="items">
    <tr><th style="width:36px">ลำดับ</th><th>รายการ</th><th class="num" style="width:64px">จำนวน</th><th class="num" style="width:96px">ราคา/หน่วย</th><th class="num" style="width:96px">จำนวนเงิน</th></tr>
    ${rows}
  </table>`;
};

const shell = (title: string, body: string): string => {
  return `<!DOCTYPE html>
<html lang="th">
<head>
<meta charset="utf-8" />
<title>${esc(title)}</title>
<style>
  ${fontCss()}
  * { box-sizing: border-box; }
  body { font-family: "Noto Sans Thai", "Thonburi", sans-serif; color: #1a1a2e; margin: 0; font-size: 12px; line-height: 1.65; }
  .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 3px solid #4f46e5; padding-bottom: 12px; margin-bottom: 20px; }
  .brand { font-size: 20px; font-weight: 700; color: #4f46e5; }
  .brand-sub { color: #6b7280; font-size: 10.5px; }
  .doc-title { text-align: right; }
  .doc-title h1 { font-size: 18px; margin: 0 0 4px; }
  .badge { display: inline-block; padding: 2px 12px; border-radius: 999px; background: #eef2ff; color: #4338ca; font-size: 10px; }
  table.meta { width: 100%; border-collapse: collapse; margin-bottom: 16px; }
  table.meta td { padding: 3px 8px 3px 0; vertical-align: top; }
  table.meta .label { color: #6b7280; width: 110px; }
  table.items { width: 100%; border-collapse: collapse; margin: 12px 0 4px; }
  table.items th { background: #4f46e5; color: #fff; text-align: left; padding: 6px 8px; font-size: 11px; }
  table.items td { border-bottom: 1px solid #e5e7eb; padding: 6px 8px; }
  table.items td.num, table.items th.num { text-align: right; }
  .total-row { display: flex; justify-content: flex-end; margin-top: 10px; }
  .total-box { background: #eef2ff; border-radius: 8px; padding: 10px 18px; text-align: right; }
  .total-box .amount { font-size: 16px; font-weight: 700; color: #4338ca; }
  .notes { background: #f9fafb; border: 1px solid #e5e7eb; border-radius: 8px; padding: 10px 12px; margin-top: 16px; white-space: pre-wrap; }
  pre.json { white-space: pre-wrap; background: #f9fafb; border: 1px solid #e5e7eb; border-radius: 8px; padding: 10px; font-size: 10px; }
  .sign { display: flex; justify-content: space-between; margin-top: 52px; }
  .sign .box { width: 44%; text-align: center; color: #6b7280; }
  .sign .line { border-bottom: 1px dotted #9ca3af; height: 42px; margin-bottom: 6px; }
  .footer { margin-top: 30px; padding-top: 8px; border-top: 1px solid #e5e7eb; color: #9ca3af; font-size: 9.5px; display: flex; justify-content: space-between; }
</style>
</head>
<body>
${body}
<div class="footer"><span>RentFlow — ระบบบริหารงานเช่าอุปกรณ์ แสง สี เสียง และจอ LED</span><span>เอกสารสร้างอัตโนมัติจากจากระบบ RentFlow</span></div>
</body>
</html>`;
};

export interface QuotationForPdf {
  number: string;
  title: string;
  status: string;
  total: unknown;
  validUntil: Date | null;
  createdAt: Date;
  items: unknown;
  notes: string | null;
  customer: { name: string } | null;
  project: { code: string; name: string } | null;
}

export interface ContractForPdf {
  number: string;
  title: string;
  status: string;
  total: unknown;
  startDate: Date;
  endDate: Date;
  terms: string | null;
  createdAt: Date;
  project: { code: string; name: string } | null;
  deposit?: unknown;
  securityDeposit?: unknown;
  acceptedBy?: string | null;
  acceptedAt?: Date | null;
}

export const quotationHtml = (quotation: QuotationForPdf): string => {
  const body = `
  <div class="header">
    <div>
      <div class="brand">RentFlow</div>
      <div class="brand-sub">ระบบบริหารงานเช่าอุปกรณ์ แสง สี เสียง และจอ LED</div>
    </div>
    <div class="doc-title">
      <h1>ใบเสนอราคา</h1>
      <div>เลขที่ ${esc(quotation.number)}</div>
      <span class="badge">${esc(QUOTATION_STATUS_TH[quotation.status] ?? quotation.status)}</span>
    </div>
  </div>
  <table class="meta">
    <tr><td class="label">ชื่อเอกสาร</td><td>${esc(quotation.title)}</td></tr>
    <tr><td class="label">ลูกค้า</td><td>${esc(quotation.customer?.name ?? "-")}</td></tr>
    ${quotation.project ? `<tr><td class="label">โปรเจกต์</td><td>${esc(quotation.project.code)} — ${esc(quotation.project.name)}</td></tr>` : ""}
    ${quotation.validUntil ? `<tr><td class="label">ใบเสนอราคานี้ใช้ได้ถึง</td><td>${thaiDate(quotation.validUntil)}</td></tr>` : ""}
    <tr><td class="label">วันที่สร้างเอกสาร</td><td>${thaiDate(quotation.createdAt)}</td></tr>
  </table>
  ${renderItems(quotation.items)}
  <div class="total-row"><div class="total-box">
    <div>ยอดรวมทั้งสิ้น</div>
    <div class="amount">${money(quotation.total)} บาท</div>
  </div></div>
  ${quotation.notes ? `<div class="notes"><strong>หมายเหตุ</strong>\n${esc(quotation.notes)}</div>` : ""}
  <div class="sign">
    <div class="box"><div class="line"></div>ผู้เสนอราคา</div>
    <div class="box"><div class="line"></div>ผู้อนุมัติ</div>
  </div>`;
  return shell(`ใบเสนอราคา ${quotation.number}`, body);
};

export const contractHtml = (contract: ContractForPdf): string => {
  const body = `
  <div class="header">
    <div>
      <div class="brand">RentFlow</div>
      <div class="brand-sub">ระบบบริหารงานเช่าอุปกรณ์ แสง สี เสียง และจอ LED</div>
    </div>
    <div class="doc-title">
      <h1>สัญญาเช่าอุปกรณ์</h1>
      <div>เลขที่ ${esc(contract.number)}</div>
      <span class="badge">${esc(CONTRACT_STATUS_TH[contract.status] ?? contract.status)}</span>
    </div>
  </div>
  <table class="meta">
    <tr><td class="label">ชื่อสัญญา</td><td>${esc(contract.title)}</td></tr>
    ${contract.project ? `<tr><td class="label">โปรเจกต์</td><td>${esc(contract.project.code)} — ${esc(contract.project.name)}</td></tr>` : ""}
    <tr><td class="label">ระยะสัญญา</td><td>${thaiDate(contract.startDate)} ถึง ${thaiDate(contract.endDate)}</td></tr>
    <tr><td class="label">มูลค่าสัญญา</td><td>${money(contract.total)} บาท</td></tr>
    <tr><td class="label">มัดจำ</td><td>${money(contract.deposit ?? 0)} บาท</td></tr>
    <tr><td class="label">เงินประกัน</td><td>${money(contract.securityDeposit ?? 0)} บาท</td></tr>
    ${contract.acceptedAt ? `<tr><td class="label">ผู้ยอมรับสัญญา</td><td>${esc(contract.acceptedBy ?? "-")} · ${thaiDate(contract.acceptedAt)}</td></tr>` : ""}
    <tr><td class="label">วันที่สร้างเอกสาร</td><td>${thaiDate(contract.createdAt)}</td></tr>
  </table>
  ${contract.terms ? `<div class="notes"><strong>เงื่อนไขและข้อกำหนด</strong>\n${esc(contract.terms)}</div>` : ""}
  <div class="sign">
    <div class="box"><div class="line"></div>ผู้ให้เช่า</div>
    <div class="box"><div class="line"></div>ผู้เช่า</div>
  </div>`;
  return shell(`สัญญา ${contract.number}`, body);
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

  async render(html: string): Promise<Buffer> {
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
      await page.setJavaScriptEnabled(false);
      await page.setRequestInterception(true);
      page.on("request", (request) => {
        const operation = request.url().startsWith("data:") ? request.continue() : request.abort();
        void operation.catch(() => undefined);
      });
      await page.setContent(html, { waitUntil: "load", timeout: 30_000 });
      const pdf = await page.pdf({
        format: "A4",
        printBackground: true,
        margin: { top: "18mm", bottom: "18mm", left: "16mm", right: "16mm" },
      });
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
