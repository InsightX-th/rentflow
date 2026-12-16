import { Prisma } from "@prisma/client";
import { expect, test } from "vitest";
import { billingDay, invoiceBalance, overdueInvoices } from "../src/invoices/balance";

test("invoice summaries use decimal amounts, including the last ten satang", () => {
  expect(invoiceBalance({ total: new Prisma.Decimal("100.10"), paid: new Prisma.Decimal(100) })).toBe(0.1);
  expect(invoiceBalance({ total: null, paid: null })).toBe(0);
});

test("unpaid invoices become overdue at the next Thai midnight", () => {
  const midnight = new Date("2026-12-16T00:00:00+07:00");
  const end = new Date("2026-12-16T23:59:59.999+07:00");
  expect(billingDay(end)).toEqual(midnight);
  expect(overdueInvoices(end).dueDate.lt).toEqual(midnight);
  expect(overdueInvoices(new Date(end.getTime() + 1)).dueDate.lt.getTime()).toBeGreaterThan(end.getTime());
  expect(overdueInvoices(end).status.in).toEqual(["SENT", "PARTIAL", "OVERDUE"]);
});
