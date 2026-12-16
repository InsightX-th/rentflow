import type { Prisma } from "@prisma/client";
import { rentalDays } from "@rentflow/shared";

export const labourCost = (row: { dailyRate: Prisma.Decimal; startDate: Date; endDate: Date; status: string }) =>
  row.status === "DECLINED" ? 0 : Number(row.dailyRate) * rentalDays(row.startDate, row.endDate);

/** A subrental rate covers one piece for the whole period. */
export const subrentalCost = (row: { rate: Prisma.Decimal; qty: number }) => Number(row.rate) * row.qty;

/** Costs recorded anywhere in the system, per project. */
export const projectCosts = async (db: Prisma.TransactionClient, projectIds: string[]) => {
  const where = { projectId: { in: projectIds } };
  const [crew, trips, subrentals, expenses] = await Promise.all([
    db.assignment.findMany({ where, select: { projectId: true, dailyRate: true, startDate: true, endDate: true, status: true } }),
    db.transportTrip.findMany({ where: { ...where, status: { not: "CANCELLED" } }, select: { projectId: true, cost: true } }),
    db.subrental.findMany({ where: { ...where, status: { not: "CANCELLED" } }, select: { projectId: true, rate: true, qty: true } }),
    db.expense.findMany({ where, select: { projectId: true, amount: true } }),
  ]);
  const sum = <T extends { projectId: string | null }>(rows: T[], id: string, value: (row: T) => number) =>
    rows.reduce((total, row) => row.projectId === id ? total + value(row) : total, 0);
  return new Map(projectIds.map((id) => {
    const costs = {
      labour: sum(crew, id, labourCost), transport: sum(trips, id, (row) => Number(row.cost)),
      subrental: sum(subrentals, id, subrentalCost), other: sum(expenses, id, (row) => Number(row.amount)),
    };
    return [id, { ...costs, total: costs.labour + costs.transport + costs.subrental + costs.other }];
  }));
};
