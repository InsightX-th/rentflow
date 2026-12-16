import { dayKey } from "./booking-calendar";

/** Persisted invoice amounts have at most two decimal places. */
export const balanceSatang = (total: string | number, paid: string | number) =>
  Math.round(Number(total) * 100) - Math.round(Number(paid) * 100);

export const paymentDefaults = (balance: number, now: Date) => ({
  amount: balance > 0 ? (balance / 100).toFixed(2) : "",
  paidAt: dayKey(now),
});

export const paymentSatang = (input: string): number =>
  /^\d{1,10}(?:\.\d{1,2})?$/.test(input) ? Math.round(Number(input) * 100) : 0;
