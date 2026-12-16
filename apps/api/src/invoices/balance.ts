import { Prisma } from "@prisma/client";

const day = 86_400_000;
const offset = 7 * 3_600_000;

/** Due dates are inclusive through the end of the Bangkok calendar day. */
export const billingDay = (now = new Date()) =>
  new Date(Math.floor((now.getTime() + offset) / day) * day - offset);

export const overdueInvoices = (now = new Date()) => ({
  status: { in: ["SENT", "PARTIAL", "OVERDUE"] },
  dueDate: { lt: billingDay(now) },
});

/** Keep Decimal precision through subtraction, including empty aggregate results. */
export const invoiceBalance = ({ total, paid }: { total: Prisma.Decimal | null; paid: Prisma.Decimal | null }) =>
  (total ?? new Prisma.Decimal(0)).minus(paid ?? 0).toNumber();
