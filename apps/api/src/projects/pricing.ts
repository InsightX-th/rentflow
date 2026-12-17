import type { Prisma } from "@prisma/client";
import { DEFAULT_RENTAL_RULES, quotationAmounts, rentalDays, rentalMultiplier, type RentalRules } from "@rentflow/shared";

export const rentalRules = async (db: Prisma.TransactionClient): Promise<RentalRules> => {
  const company = await db.companyProfile.findFirst({ select: { dayRates: true, extraDayRate: true, overtimeHours: true } });
  if (!company) return DEFAULT_RENTAL_RULES;
  const dayRates = Array.isArray(company.dayRates) ? company.dayRates.map(Number).filter((rate) => rate > 0) : [];
  return {
    dayRates: dayRates.length ? dayRates : DEFAULT_RENTAL_RULES.dayRates,
    extraDayRate: Number(company.extraDayRate), overtimeHours: company.overtimeHours,
  };
};

type Rates = { dailyRate: Prisma.Decimal; promoRate: Prisma.Decimal | null; rateType: string };

/** Rate actually charged, per day or per booking: the promotional one while it is set. */
export const rentalRate = (equipment: Rates): number => Number(equipment.promoRate ?? equipment.dailyRate);

/** Price of one booking for its whole period. */
export const bookingPrice = (row: { qty: number; startDate: Date; endDate: Date; equipment: Rates }, rules: RentalRules) => {
  const days = rentalDays(row.startDate, row.endDate);
  // A flat price is paid once for the booking, however many days it runs.
  const multiplier = row.equipment.rateType === "FLAT" ? 1 : rentalMultiplier(days, rules);
  const unitPrice = Math.round(rentalRate(row.equipment) * multiplier * 100) / 100;
  return { days, multiplier, unitPrice, total: Math.round(unitPrice * row.qty * 100) / 100 };
};

export const projectPricing = async (db: Prisma.TransactionClient, projectId: string) => {
  const project = await db.project.findUniqueOrThrow({
    where: { id: projectId },
    select: {
      customer: { select: { discountPercent: true } },
      reservations: {
        where: { status: { not: "CANCELLED" } }, orderBy: [{ startDate: "asc" }, { id: "asc" }],
        include: { equipment: { select: { id: true, sku: true, name: true, dailyRate: true, promoRate: true, rateType: true } } },
      },
    },
  });
  const rules = await rentalRules(db);
  const discountPercent = Number(project.customer.discountPercent);
  // A booking that went out in parts is several rows; the customer still sees one line.
  const merged = new Map<string, (typeof project.reservations)[number]>();
  for (const row of project.reservations) {
    const key = [row.equipmentId, row.startDate.getTime(), row.endDate.getTime()].join();
    const same = merged.get(key);
    merged.set(key, same ? { ...same, qty: same.qty + row.qty } : row);
  }
  const rows = [...merged.values()].map((row) => {
    const { days, multiplier, unitPrice } = bookingPrice(row, rules);
    return {
      id: row.id, equipmentId: row.equipmentId, sku: row.equipment.sku, name: row.equipment.name, quantity: row.qty,
      dailyRate: rentalRate(row.equipment), rateType: row.equipment.rateType, days, multiplier, unitPrice, discountPercent,
    };
  });
  const amounts = quotationAmounts(rows, { discount: 0, shippingFee: 0, depositPercent: 0 });
  return {
    lines: rows.map((row, index) => ({ ...row, total: amounts.lines[index] / 100 })),
    regular: amounts.regular / 100, total: amounts.price / 100, discountPercent,
  };
};
