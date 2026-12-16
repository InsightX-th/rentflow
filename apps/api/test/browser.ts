import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import puppeteer, { type Browser, type ElementHandle, type Page } from "puppeteer-core";
import type { Harness, Role } from "./harness";

const chrome = [process.env.CHROME_PATH, "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome", "/usr/bin/chromium"]
  .find((path): path is string => Boolean(path) && existsSync(path ?? ""));

export const launch = (args: string[] = []) => {
  assert.ok(chrome, "Chrome is required for the UI tests");
  return puppeteer.launch({ executablePath: chrome, headless: true, args, defaultViewport: { width: 1440, height: 1000 } });
};

const pause = (ms: number) => new Promise((done) => setTimeout(done, ms));
/** Day key in Thailand, offset from today. */
export const day = (offset: number) => new Date(Date.now() + 7 * 3_600_000 + offset * 86_400_000).toISOString().slice(0, 10);

/** Drives the app the way a person does: by visible label and button text. */
export class Screen {
  readonly problems: string[] = [];

  private constructor(readonly page: Page, private readonly origin: string) {
    page.on("pageerror", (error) => this.problems.push(`${page.url()} ${String(error)}`));
    page.on("response", (response) => { if (response.status() >= 500) this.problems.push(`${response.status()} ${response.url()}`); });
  }

  static async open(browser: Browser, app: Harness, role?: Role) {
    const context = await browser.createBrowserContext();
    const screen = new Screen(await context.newPage(), app.origin);
    if (role) {
      const { email, password } = app.credentials(role);
      await screen.go("/login");
      await screen.fill("อีเมล", email);
      await screen.fill("รหัสผ่าน", password);
      await screen.press("เข้าสู่ระบบ");
      await screen.until(() => location.pathname === "/dashboard", "dashboard after sign-in");
    }
    return screen;
  }

  async go(path: string) {
    await this.page.goto(this.origin + path, { waitUntil: "networkidle0" });
  }

  async until(check: (...args: string[]) => unknown, what: string, ...args: string[]) {
    await this.page.waitForFunction(check, { timeout: 8000 }, ...args).catch(async () => {
      const text = await this.page.evaluate(() => [...document.querySelectorAll("[role=dialog],[role=alert],main")].map((el) => (el as HTMLElement).innerText).join("\n").slice(0, 900));
      throw new Error(`Timed out waiting for ${what}. Screen:\n${text}`);
    });
  }

  sees(text: string) {
    return this.until((wanted) => document.body.innerText.includes(wanted ?? ""), `text "${text}"`, text);
  }

  /** The open dialog, or the page when there is none. */
  private async find(kind: "button" | "label", text: string): Promise<ElementHandle<HTMLElement>> {
    for (let attempt = 0; attempt < 40; attempt++) {
      const handle = await this.page.evaluateHandle((kind, text) => {
        const visible = (el: Element) => (el as HTMLElement).offsetParent !== null || el.getClientRects().length > 0;
        const dialogs = [...document.querySelectorAll("[role=dialog],[role=menu]")].filter(visible);
        const root = dialogs.at(-1) ?? document.body;
        const name = (el: Element) => (el.textContent?.replace(/\s+/g, " ").trim() || el.getAttribute("aria-label") || "");
        const candidates = [...root.querySelectorAll(kind === "label" ? "label" : "button,a[href],[role^=menuitem],[role=tab],[role=radio]")].filter(visible);
        return candidates.find((el) => name(el) === text) ?? candidates.find((el) => name(el).startsWith(text) || el.getAttribute("aria-label") === text) ?? null;
      }, kind, text);
      const element = handle.asElement() as ElementHandle<HTMLElement> | null;
      if (element) return element;
      await pause(150);
    }
    throw new Error(`No ${kind} "${text}" on ${this.page.url()}`);
  }

  async press(text: string) {
    const element = await this.find("button", text);
    await element.evaluate((el) => el.scrollIntoView({ block: "center" }));
    await pause(60);
    await element.click();
    await pause(250);
  }

  /** Types, chooses an option, or picks a day, depending on what the label belongs to. */
  async fill(label: string, value: string) {
    const element = await this.find("label", label);
    const id = await element.evaluate((el) => el.getAttribute("for") ?? "");
    const field = await this.page.$(`[id="${id}"]`);
    assert.ok(field, `"${label}" has no field`);
    const kind = await field.evaluate((el) => el.matches("input,textarea") ? "text" : el.getAttribute("role") === "combobox" ? "select" : "date");
    await field.evaluate((el) => el.scrollIntoView({ block: "center" }));
    if (kind === "text") {
      await field.click({ count: 3 });
      await this.page.keyboard.press("Backspace");
      await field.type(value);
    } else if (kind === "select") {
      await field.click();
      await this.option(value);
    } else {
      await field.click();
      await this.pickDay(value);
    }
  }

  private async option(text: string) {
    await this.until((wanted) => [...document.querySelectorAll("[role=option]")].some((el) => el.textContent?.includes(wanted ?? "")), `option "${text}"`, text);
    const handle = await this.page.evaluateHandle((wanted) => [...document.querySelectorAll("[role=option]")].find((el) => el.textContent?.includes(wanted)) ?? null, text);
    const element = handle.asElement() as ElementHandle<HTMLElement>;
    await element.evaluate((el) => el.scrollIntoView({ block: "center" }));
    await pause(120);
    await element.click();
    await pause(200);
  }

  async pickDay(key: string) {
    const cell = `[data-value="${key}"]:not([data-outside-view]):not([data-disabled])`;
    await this.page.waitForSelector("[data-value]", { timeout: 4000 });
    for (let month = 0; month < 3 && !await this.page.$(cell); month++) {
      await this.page.evaluate(() => {
        const buttons = [...document.querySelectorAll("button")].filter((el) => /next month|เดือนถัดไป/i.test(el.getAttribute("aria-label") ?? "") && el.closest("[data-slot=content],[role=dialog]"));
        buttons.at(-1)?.click();
      });
      await pause(250);
    }
    const target = await this.page.$(cell);
    assert.ok(target, `day ${key} is not in the calendar`);
    await target.click();
    await pause(250);
  }

  /** For selects that only carry an aria-label; takes the last one on the page. */
  async choose(ariaLabel: string, option: string, within = "body") {
    const field = (await this.page.$$(`${within} [aria-label="${ariaLabel}"]`)).at(-1);
    assert.ok(field, `no "${ariaLabel}"`);
    await field.click();
    await this.option(option);
  }

  closed() {
    return this.until(() => !document.querySelector("[role=dialog]"), "the dialog to close");
  }

  /** Presses the save button and waits until the form accepts it. */
  async save(button = "บันทึก") {
    await this.press(button);
    await this.closed();
    await pause(200);
  }
}
