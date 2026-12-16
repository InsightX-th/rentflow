import { expect, test } from "vitest";
import { DEFAULT_RENTAL_RULES as rules, rentalDays, rentalMultiplier } from "../src";

test("a started day is a full day", () => {
  expect(rentalDays("2026-12-01T09:00:00+07:00", "2026-12-01T22:00:00+07:00")).toBe(1);
  expect(rentalDays("2026-12-01T09:00:00+07:00", "2026-12-02T22:00:00+07:00")).toBe(2);
  expect(rentalDays("2026-12-01", "2026-12-04")).toBe(3);
});

test("the multiplier follows the table, then grows per extra day", () => {
  expect([1, 2, 5, 7, 8, 11].map((days) => rentalMultiplier(days, rules))).toEqual([1, 1.5, 3, 3.5, 3.75, 4.5]);
  expect(rentalMultiplier(3, { ...rules, dayRates: [1] })).toBe(1.5);
});
