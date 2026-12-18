import { describe, expect, test } from "vitest";
import type { Customer } from "@prisma/client";
import { canAccess, resolvePermissions } from "../src/auth/permissions";
import { bahtText } from "../src/documents/baht-text";
import { documentCustomer } from "../src/documents/document-data";
import { reportHtml } from "../src/documents/report.html";
import { rentalQuotationHtml, toParagraphs } from "../src/documents/rental-quotation.html";
import { assetCode, SCANNABLE, unitCode } from "../src/operations/unit-code";

describe("bahtText", () => {
  test.each([
    ["0.00", "ศูนย์บาทถ้วน"], ["1.00", "หนึ่งบาทถ้วน"], ["11.00", "สิบเอ็ดบาทถ้วน"], ["21.00", "ยี่สิบเอ็ดบาทถ้วน"],
    ["101.00", "หนึ่งร้อยเอ็ดบาทถ้วน"], ["0.25", "ยี่สิบห้าสตางค์"], ["0.01", "หนึ่งสตางค์"], ["10.50", "สิบบาทห้าสิบสตางค์"],
    ["1000000.00", "หนึ่งล้านบาทถ้วน"], ["1000001.00", "หนึ่งล้านเอ็ดบาทถ้วน"], ["11000000.00", "สิบเอ็ดล้านบาทถ้วน"],
    ["89922.80", "แปดหมื่นเก้าพันเก้าร้อยยี่สิบสองบาทแปดสิบสตางค์"],
  ])("%s", (amount, text) => expect(bahtText(amount)).toBe(text));

  test("rejects negative amounts", () => expect(() => bahtText("-1.00")).toThrow());
});

describe("PDF template", () => {
  test("customer contact fields in rental documents follow the current permission", () => {
    const details = {
      address: "Test address", province: "Test province", phone: "020000000",
      email: "customer@example.test", taxId: "0000000000000",
    };
    const customer = { name: "Test customer", ...details } as Customer;
    const viewer = (level: "NONE" | "READ") => ({
      role: "SALES", permissions: resolvePermissions("SALES", [{ resource: "customers", level }]),
    });

    expect(documentCustomer(customer, viewer("NONE"))).toEqual({
      name: "Test customer", address: null, province: null, phone: null, email: null, taxId: null,
    });
    expect(documentCustomer(customer, viewer("READ"))).toBe(customer);
  });

  test("long text keeps every character", () => {
    const text = `${"ก".repeat(1600)}\n\n${"ข ".repeat(700)}`;
    const blocks = toParagraphs(text);
    expect(blocks.every((block) => block.length <= 501)).toBe(true);
    expect(blocks.join("").replace(/\s/g, "")).toBe(text.replace(/\s/g, ""));
  });

  test("escapes every field", () => {
    const evil = `<img src=x onerror="alert('1')">`;
    const html = rentalQuotationHtml({
      company: { name: evil, address: evil, phone: evil, taxId: evil, website: evil }, logo: null, title: evil, number: evil,
      issuedAt: evil, validity: { days: 1, expiresAt: evil }, signs: [evil, evil], orderNumber: evil, period: evil, shippingMethod: evil,
      customer: { name: evil, billingName: evil, address: evil, phone: evil, email: evil, taxId: evil },
      items: [{ name: evil, variant: evil, detail: evil, quantity: evil, unitPrice: evil, discount: evil, total: evil }],
      summary: [{ label: evil, value: evil, note: evil }], netAmount: evil, netText: evil, banks: [{ name: evil, account: evil, logo: null }],
      payment: null, notes: [evil], terms: { title: evil, paragraphs: [evil] }, checks: null,
    });
    expect(html).not.toContain("<img");
  });
});

describe("report document", () => {
  const evil = `<img src=x onerror="alert('1')">`;
  const base = {
    company: { name: evil, address: evil, phone: evil, taxId: evil, website: evil }, logo: null, banks: [], title: evil, period: evil, issuedAt: evil, issuedBy: evil, note: evil,
    kpis: [{ label: evil, value: 1, format: "money" as const }],
    chart: { format: "money" as const, time: false, series: [evil], points: [{ label: evil, values: [5] }] },
    columns: [{ key: "a", label: evil, format: "text" as const }, { key: "b", label: "ยอด", format: "money" as const }, { key: "c", label: "สัดส่วน", format: "percent" as const }],
  };
  test("escapes every field and adds up the money, not the percentages", () => {
    const html = reportHtml({ ...base, rows: [{ a: evil, b: 1200.5, c: 60 }, { a: "x", b: 800, c: 40 }] });
    expect(html).not.toContain("<img");
    expect(html).toMatch(/<tr class="total"><td class="l">รวม<\/td><td class="r">2,000\.50<\/td><td class="r"><\/td><\/tr>/);
  });
  test("says so when there is nothing to show", () => expect(reportHtml({ ...base, rows: [] })).toContain("ไม่มีข้อมูลในช่วงนี้"));
});

describe("unit codes", () => {
  test("follow the RF-SKU-WAREHOUSE pattern", () => expect(assetCode("WM-001", "BKK", 7)).toBe("RF-WM-001-BKK07"));
  test("stay scannable when names are Thai", () => expect(assetCode("ไมค์", "คลัง", 1)).toMatch(SCANNABLE));
  test("fall back to the serial number", () => expect(unitCode({ qrCode: null, serialNumber: "SN-1" })).toBe("SN-1"));
  test("reject text Code 128 cannot hold", () => expect(SCANNABLE.test("ไมค์")).toBe(false));
});

describe("role permissions", () => {
  const sales = {
    role: "SALES",
    permissions: resolvePermissions("SALES", [{ resource: "customers", level: "NONE" }, { resource: "invoices", level: "READ" }]),
  };
  test("overrides replace the defaults", () => {
    expect(canAccess(sales, "/api/customers/1", "GET")).toBe(false);
    expect(canAccess(sales, "/api/invoices", "GET")).toBe(true);
    expect(canAccess(sales, "/api/invoices", "POST")).toBe(false);
    expect(canAccess(sales, "/api/projects", "POST")).toBe(true);
  });
  test.each(["users", "roles", "company", "constructor"])("%s stays owner-only", (path) => {
    const forged = { role: "SALES", permissions: resolvePermissions("SALES", [{ resource: path, level: "WRITE" }]) };
    expect(canAccess(forged, `/api/${path}`, "GET")).toBe(false);
  });
});
