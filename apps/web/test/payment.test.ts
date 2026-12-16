import { expect, test } from "vitest";
import { balanceSatang, paymentDefaults, paymentSatang } from "../app/utils/payment";

test("the last ten satang can be entered or accepted from the form default", () => {
  const balance = balanceSatang("100.10", "100.00");
  expect(balance).toBe(10);
  expect(paymentSatang("0.10")).toBe(balance);
  expect(paymentSatang("0.11")).toBeGreaterThan(balance);
  expect(paymentSatang("0.101")).toBe(0);
  expect(paymentSatang("1e2")).toBe(0);
  expect(paymentDefaults(balance, new Date()).amount).toBe("0.10");
});

test("the payment form uses the Bangkok business day", () => {
  for (const time of ["00:00:00", "06:59:59", "07:00:00", "23:59:59"]) {
    expect(paymentDefaults(100, new Date(`2026-12-16T${time}+07:00`)).paidAt).toBe("2026-12-16");
  }
});
