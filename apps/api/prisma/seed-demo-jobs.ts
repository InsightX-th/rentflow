import type { PrismaClient } from "@prisma/client";

const DAY = 86_400_000;
/** A Bangkok wall-clock time relative to today. */
const at = (days: number, hour = 9) => {
  const now = new Date(Date.now() + 7 * 3_600_000);
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + days, hour - 7));
};

interface Job {
  name: string; customer: number; venue: string; province: string; start: number; end: number;
  status: string; stage: string; rental: "RESERVED" | "OUT" | "RETURNED"; items: [sku: string, qty: number][];
  quote: string; invoice?: "SENT" | "PARTIAL" | "PAID" | "OVERDUE";
}

const jobs: Job[] = [
  { name: "eSports Arena Championship", customer: 1, venue: "อารีน่า ฮอลล์ 2", province: "นนทบุรี", start: -10, end: -7, status: "DISPATCHED", stage: "OUT", rental: "OUT", items: [["SHURE-ULXD", 4], ["YAMAHA-QL1", 1]], quote: "ACCEPTED", invoice: "OVERDUE" },
  { name: "Live Streaming — FinTech Webinar", customer: 1, venue: "สตูดิโอ ทองหล่อ", province: "กรุงเทพมหานคร", start: -4, end: -3, status: "COMPLETED", stage: "RETURNED", rental: "RETURNED", items: [["SHURE-ULXD", 4]], quote: "ACCEPTED", invoice: "PAID" },
  { name: "Outdoor Concert — Beach Weekend", customer: 5, venue: "ลานชายหาด", province: "ประจวบคีรีขันธ์", start: -1, end: 1, status: "ON_SITE", stage: "OUT", rental: "OUT", items: [["JBL-VTXA12", 16], ["JBL-VTXB28", 6], ["SHURE-ULXD", 8]], quote: "ACCEPTED", invoice: "PARTIAL" },
  { name: "Product Launch — Beauty Next Serum", customer: 0, venue: "ลานกิจกรรม ชั้น 1", province: "กรุงเทพมหานคร", start: 1, end: 2, status: "PREPARING", stage: "PACKED", rental: "RESERVED", items: [["RCF-HDL30A", 8], ["LED-P39", 20], ["BEAM-230W7R", 8]], quote: "ACCEPTED", invoice: "SENT" },
  { name: "ThaiTech Annual Meeting", customer: 1, venue: "ศูนย์ประชุม ฮอลล์ A", province: "กรุงเทพมหานคร", start: 2, end: 4, status: "CONFIRMED", stage: "PICKING", rental: "RESERVED", items: [["RCF-HDL30A", 12], ["YAMAHA-QL1", 2], ["ROBE-SPOT", 6]], quote: "ACCEPTED", invoice: "PAID" },
  { name: "งานแต่งงาน คุณศิริพร & คุณณัฐวุฒิ", customer: 3, venue: "โรงแรมริมน้ำ แกรนด์บอลรูม", province: "ชลบุรี", start: 5, end: 6, status: "CONFIRMED", stage: "BOOKED", rental: "RESERVED", items: [["RCF-HDL30A", 4], ["SHURE-ULXD", 2]], quote: "ACCEPTED" },
  { name: "พิธีพระราชทานปริญญาบัตร", customer: 4, venue: "หอประชุมมหาวิทยาลัย", province: "นนทบุรี", start: 9, end: 11, status: "CONFIRMED", stage: "BOOKED", rental: "RESERVED", items: [["JBL-VTXA12", 24], ["LED-P39", 24]], quote: "ACCEPTED" },
  { name: "Health Summit 2027", customer: 2, venue: "ห้องประชุมใหญ่", province: "กรุงเทพมหานคร", start: 12, end: 13, status: "QUOTED", stage: "BOOKED", rental: "RESERVED", items: [["SHURE-ULXD", 6]], quote: "SENT" },
];

/** Jobs, documents, crew and deliveries around today, so every screen has something to show. */
export const seedDemoJobs = async (db: PrismaClient) => {
  const year = new Date().getFullYear();
  if (await db.project.findUnique({ where: { code: `PRJ-${year}-0901` } })) return;
  const [customers, users, warehouse] = await Promise.all([
    db.customer.findMany({ orderBy: { createdAt: "asc" } }), db.user.findMany({ where: { email: { endsWith: "@rentflow.demo" } } }),
    db.warehouse.findUniqueOrThrow({ where: { code: "WH-01" } }),
  ]);
  const person = (role: string) => users.find((user) => user.role === role)!.id;
  const van = await db.vehicle.upsert({ where: { plate: "ฮค-8192 กทม." }, update: {}, create: { plate: "ฮค-8192 กทม.", name: "รถตู้ 1", type: "VAN", capacity: "1,000 กก." } });
  const truck = await db.vehicle.upsert({ where: { plate: "3ฒก-1024 กทม." }, update: {}, create: { plate: "3ฒก-1024 กทม.", name: "หกล้อ 1", type: "TRUCK", capacity: "5,500 กก." } });

  for (const [index, job] of jobs.entries()) {
    const no = `${year}-09${String(index + 1).padStart(2, "0")}`;
    const [startDate, endDate] = [at(job.start), at(job.end, 22)];
    const customerId = customers[job.customer].id;
    const project = await db.project.create({ data: {
      code: `PRJ-${no}`, name: job.name, customerId, managerId: person("PROJECT_MANAGER"), venue: job.venue, province: job.province,
      startDate, endDate, status: job.status, warehouseStage: job.stage,
      milestones: {
        prepareAt: at(job.start - 1), deliverAt: at(job.start, 7), setupAt: at(job.start, 9), startAt: at(job.start, 13),
        endAt: at(job.end, 18), teardownAt: at(job.end, 19), returnAt: at(job.end, 23),
      },
    } });
    const days = Math.max(1, job.end - job.start);
    const lines: { description: string; quantity: number; unitPrice: number }[] = [];
    for (const [sku, qty] of job.items) {
      const equipment = await db.equipment.findUniqueOrThrow({ where: { sku } });
      const reservation = await db.reservation.create({ data: { projectId: project.id, equipmentId: equipment.id, qty, startDate, endDate, status: job.rental } });
      lines.push({ description: `${equipment.name} (${days} วัน)`, quantity: qty, unitPrice: Number(equipment.dailyRate) * days });
      if (job.rental === "RESERVED") continue;
      const units = await db.equipmentUnit.findMany({ where: { equipmentId: equipment.id, status: "AVAILABLE" }, take: qty, orderBy: { serialNumber: "asc" } });
      const returned = job.rental === "RETURNED";
      await db.reservationUnit.createMany({ data: units.map((unit) => ({ reservationId: reservation.id, unitId: unit.id, outAt: startDate, returnedAt: returned ? endDate : null })) });
      const move = { equipmentId: equipment.id, warehouseId: warehouse.id, qty, projectId: project.id, reference: `reservation:${reservation.id}` };
      await db.stockMove.create({ data: { ...move, type: "OUT", createdAt: startDate } });
      if (returned) await db.stockMove.create({ data: { ...move, type: "IN", createdAt: endDate } });
      else {
        await db.equipmentUnit.updateMany({ where: { id: { in: units.map((unit) => unit.id) } }, data: { status: "OUT" } });
        await db.equipment.update({ where: { id: equipment.id }, data: { availableQty: { decrement: qty } } });
      }
    }
    const total = lines.reduce((sum, line) => sum + line.quantity * line.unitPrice, 0);
    await db.quotation.create({ data: {
      number: `QT-${no}`, projectId: project.id, customerId, title: job.name, status: job.quote, total, items: lines,
      depositPercent: 5, shippingMethod: "ขนส่งโดยบริษัท",
      validUntil: at(job.start + 15), notes: "ราคารวมค่าขนส่งในกรุงเทพฯ และปริมณฑล", createdAt: at(Math.min(-1, job.start - 12)),
    } });
    if (job.quote === "ACCEPTED") {
      await db.contract.create({ data: {
        number: `CT-${no}`, projectId: project.id, title: `สัญญาเช่า ${job.name}`, status: job.rental === "RETURNED" ? "COMPLETED" : "ACTIVE",
        startDate, endDate, total, deposit: total / 2, securityDeposit: 20000, terms: "1. ผู้เช่าดูแลอุปกรณ์ตลอดระยะเวลาเช่า\n2. ส่งคืนตามวันที่กำหนด\n3. ชำระมัดจำ 50% ก่อนวันงาน",
        acceptedBy: customers[job.customer].name, acceptedAt: at(Math.min(-1, job.start - 8)),
      } });
    }
    if (job.invoice) {
      const vat = Math.round(total * 7) / 100;
      const due = total + vat;
      const paid = job.invoice === "PAID" ? due : job.invoice === "PARTIAL" ? total / 2 : 0;
      const invoice = await db.invoice.create({ data: {
        number: `INV-${no}`, projectId: project.id, customerId, status: job.invoice, issueDate: at(job.start - 5), dueDate: at(job.start + 5),
        subtotal: total, vat, total: due, paid, items: lines,
      } });
      if (paid) await db.payment.create({ data: { invoiceId: invoice.id, amount: paid, method: "TRANSFER", reference: `TR-${no}`, paidAt: at(Math.min(0, job.start - 2)) } });
    }
    if (job.end >= 0) {
      const crew = { projectId: project.id, startDate, endDate };
      await db.assignment.create({ data: { ...crew, userId: person("CREW"), role: "CREW", status: "ACCEPTED", dailyRate: 1200 } });
      await db.assignment.create({ data: { ...crew, userId: person("TECHNICIAN"), role: "TECHNICIAN", status: index % 2 ? "PENDING" : "ACCEPTED", dailyRate: 2000 } });
      const trip = { projectId: project.id, vehicleId: index % 2 ? van.id : truck.id };
      if (job.start > 0) await db.transportTrip.create({ data: { ...trip, type: "DELIVERY", scheduledAt: at(job.start, 7), from: "คลังกลางบางนา", to: job.venue, distanceKm: 35, cost: 1800 } });
      await db.transportTrip.create({ data: { ...trip, type: "RETURN", scheduledAt: at(job.end, 23), from: job.venue, to: "คลังกลางบางนา", distanceKm: 35, cost: 1800 } });
      await db.expense.create({ data: { projectId: project.id, category: "FOOD", description: "อาหารทีมงานติดตั้ง", amount: 850, spentAt: at(Math.min(0, job.start)) } });
    }
  }

  await db.customer.update({ where: { id: customers[0].id }, data: { creditDays: 30, creditLimit: 500000, discountPercent: 5 } });
  const supplier = await db.supplier.create({ data: { name: "บริษัท ออดิโอ พาร์ทเนอร์ส จำกัด", contact: "คุณสุชาติ", phone: "02-000-4716", email: "partner@supplier.example" } });
  await db.subrental.create({ data: { supplierId: supplier.id, equipmentName: "Shure Axient Digital AD2", qty: 8, rate: 750, startDate: at(2), endDate: at(5) } });
  const mixer = await db.equipment.findUniqueOrThrow({ where: { sku: "ROBE-SPOT" } });
  await db.maintenanceLog.create({ data: { equipmentId: mixer.id, type: "REPAIR", description: "หลอดไม่ติดเป็นบางครั้ง", status: "OPEN" } });
  await db.inspection.createMany({ data: ["PASS", "PASS", "PASS", "NOTE"].map((result) => ({ equipmentId: mixer.id, type: "PERIODIC", result, notes: result === "NOTE" ? "มีรอยขีดข่วนที่ตัวถัง" : null })) });
  const owner = users.find((user) => user.role === "OWNER");
  if (owner) await db.task.createMany({ data: [
    { title: "ต่อประกันภัยอุปกรณ์ประจำปี", dueAt: at(20, 17), createdById: owner.id, assigneeId: owner.id },
    { title: "ยืนยันรถขนส่งงาน Product Launch", priority: "HIGH", projectId: (await db.project.findUniqueOrThrow({ where: { code: `PRJ-${year}-0904` } })).id, dueAt: at(0, 17), createdById: owner.id, assigneeId: owner.id },
  ] });
  const crew = person("CREW");
  await db.timeLog.createMany({ data: [3, 4, 10].map((days) => ({ userId: crew, clockIn: at(-days, 9), clockOut: new Date(at(-days, 9).getTime() + 11 * DAY / 24) })) });
};
