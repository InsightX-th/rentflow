import { expect, test } from "vitest";
import { quotationAmounts } from "../src/quotation";

test("discounts, VAT inside the total and deposit", () => {
  // 2 × 4,000 at 12.5% off, 700 extra discount, free delivery, 5% deposit.
  const amounts = quotationAmounts([{ quantity: 2, unitPrice: 4000, discountPercent: 12.5 }], { discount: 700, shippingFee: 0, depositPercent: 5 });
  expect(amounts).toEqual({
    lines: [700_000], regular: 800_000, price: 700_000, extraDiscount: 70_000, shipping: 0,
    withVat: 630_000, beforeVat: 588_785, vat: 41_215, deposit: 31_500, net: 661_500,
  });
});

test("satang never drift and shipping carries no deposit", () => {
  const amounts = quotationAmounts([{ quantity: 3, unitPrice: 0.1 }, { quantity: 1, unitPrice: 0.2 }], { discount: 0, shippingFee: 100, depositPercent: 50 });
  expect(amounts.price).toBe(50);
  expect(amounts.withVat).toBe(10_050);
  expect(amounts.beforeVat + amounts.vat).toBe(amounts.withVat);
  expect(amounts.deposit).toBe(0);
});
