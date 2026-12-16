/** Price multiplier per rental length: dayRates[0] is one day. Every further day adds extraDayRate. */
export interface RentalRules { dayRates: number[]; extraDayRate: number; overtimeHours: number }

export const DEFAULT_RENTAL_RULES: RentalRules = { dayRates: [1, 1.5, 2, 2.5, 3, 3.25, 3.5], extraDayRate: 0.25, overtimeHours: 8 };

/** Every started 24 hours counts as a day. */
export const rentalDays = (start: Date | string, end: Date | string): number =>
  Math.max(1, Math.ceil((new Date(end).getTime() - new Date(start).getTime()) / 86_400_000));

export const rentalMultiplier = (days: number, { dayRates, extraDayRate }: RentalRules): number => {
  const known = dayRates[Math.min(days, dayRates.length) - 1] ?? 1;
  return Math.round((known + Math.max(0, days - dayRates.length) * extraDayRate) * 100) / 100;
};
