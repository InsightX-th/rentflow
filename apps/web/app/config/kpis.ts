export type KpiTone = "primary" | "success" | "warning" | "error" | "secondary";

export interface KpiCard {
  label: string;
  value: string;
  sub?: string;
  icon: string;
  tone: KpiTone;
  to?: string;
}

type Values = Record<string, number>;
interface Format { money: (value: number) => string; number: (value: number) => string }
type Builder = (values: Values, format: Format) => KpiCard[];

const card = (label: string, value: string, icon: string, tone: KpiTone, sub?: string, to?: string): KpiCard =>
  ({ label, value, icon: `solar:${icon}-linear`, tone, sub, to });
/** Red only when there is something to fix. */
const alertTone = (count: number | undefined): KpiTone => count ? "error" : "success";

/** Page → tiles. The numbers come from GET /workspace/kpis/:page. */
export const kpiBuilders: Record<string, Builder> = {
  tasks: (v, f) => [
    card("งานค้างของฉัน", f.number(v.pending ?? 0), "checklist-minimalistic", "primary"),
    card("เกินกำหนด", f.number(v.overdue ?? 0), "danger-triangle", alertTone(v.overdue)),
    card("ครบกำหนดวันนี้", f.number(v.dueToday ?? 0), "bell", v.dueToday ? "warning" : "success"),
    card("เสร็จแล้ว", f.number(v.done ?? 0), "check-circle", "success"),
  ],
  quotations: (v, f) => [
    card("รอลูกค้าตอบรับ", f.number(v.waiting ?? 0), "clock-circle", "warning", f.money(v.waitingValue ?? 0)),
    card("อนุมัติแล้ว", f.number(v.accepted ?? 0), "check-circle", "success", f.money(v.acceptedValue ?? 0)),
    card("อัตราปิดการขาย", `${v.winRate ?? 0}%`, "graph-up", "primary", `${f.number(v.decided ?? 0)} ที่ตัดสินแล้ว`),
    card("ใกล้หมดอายุ (3 วัน)", f.number(v.expiring ?? 0), "bell", alertTone(v.expiring)),
  ],
  contracts: (v, f) => [
    card("สัญญาทั้งหมด", f.number(v.total ?? 0), "document-text", "primary"),
    card("รอลูกค้ายอมรับ", f.number(v.waiting ?? 0), "clock-circle", v.waiting ? "warning" : "success"),
    card("อยู่ระหว่างเช่า", f.number(v.active ?? 0), "calendar-mark", "secondary"),
    card("เงินประกันที่ถือไว้", f.money(v.held ?? 0), "wallet", "primary"),
  ],
  customers: (v, f) => [
    card("ลูกค้าทั้งหมด", f.number(v.total ?? 0), "buildings", "primary", `${f.number(v.companies ?? 0)} นิติบุคคล`),
    card("ลูกค้าที่มีงานใน 6 เดือน", f.number(v.recent ?? 0), "calendar-mark", "primary"),
    ...(v.outstanding === undefined ? [] : [
      card("ยอดค้างชำระ", f.money(v.outstanding), "bill-list", "warning", undefined, "/invoices"),
      card("เกินกำหนดชำระ", f.money(v.overdue ?? 0), "danger-triangle", alertTone(v.overdue), undefined, "/invoices"),
    ]),
  ],
  suppliers: (v, f) => [
    card("ซัพพลายเออร์", f.number(v.total ?? 0), "shop", "primary"),
    card("เช่าช่วงที่กำลังดำเนินการ", f.number(v.active ?? 0), "hand-shake", "warning"),
    card("ยอดจ่ายสะสม", f.money(v.spent ?? 0), "wallet", "primary"),
  ],
  invoices: (v, f) => [
    card("ยอดค้างชำระ", f.money(v.outstanding ?? 0), "bill-list", "warning", `${f.number(v.outstandingCount ?? 0)} ใบ`),
    card("เกินกำหนด", f.money(v.overdue ?? 0), "danger-triangle", alertTone(v.overdue), `${f.number(v.overdueCount ?? 0)} ใบ`),
    card("รับชำระเดือนนี้", f.money(v.received ?? 0), "wallet", "success", `${f.number(v.receivedCount ?? 0)} รายการ`),
    card("ฉบับร่าง", f.number(v.drafts ?? 0), "document", "primary", "รอออกเอกสาร"),
  ],
  subrentals: (v, f) => [
    card("กำลังเช่าอยู่", f.number(v.active ?? 0), "box-minimalistic", "primary", `${f.number(v.pieces ?? 0)} ชิ้น`),
    card("เลยกำหนดคืน", f.number(v.late ?? 0), "clock-circle", alertTone(v.late)),
    card("คืนซัพพลายเออร์แล้ว", f.number(v.returned ?? 0), "check-circle", "success"),
    card("ต้นทุนเช่าช่วงเดือนนี้", f.money(v.cost ?? 0), "wallet", "warning"),
  ],
  maintenance: (v, f) => [
    card("แจ้งซ่อมใหม่", f.number(v.open ?? 0), "sledgehammer", v.open ? "warning" : "success"),
    card("กำลังซ่อม", f.number(v.working ?? 0), "hourglass", "primary"),
    card("ค่าซ่อมเดือนนี้", f.money(v.cost ?? 0), "wallet", "secondary"),
    card("หน่วยงดให้เช่า", f.number(v.blocked ?? 0), "box-minimalistic", alertTone(v.blocked)),
  ],
  inspections: (v, f) => [
    card("ตรวจแล้ว 30 วัน", f.number(v.total ?? 0), "clipboard-check", "primary"),
    card("ไม่ผ่าน", f.number(v.failed ?? 0), "danger-triangle", alertTone(v.failed)),
    card("มีข้อสังเกต", f.number(v.notes ?? 0), "document-text", v.notes ? "warning" : "success"),
    card("อัตราผ่าน 30 วัน", `${v.passRate ?? 0}%`, "check-circle", "success"),
  ],
  transport: (v, f) => [
    card("รถพร้อมใช้งาน", f.number(v.vehicles ?? 0), "delivery", "success"),
    card("เที่ยวรถใน 7 วัน", f.number(v.trips ?? 0), "calendar-mark", "primary"),
    card("กำลังขนส่ง", f.number(v.moving ?? 0), "routing", "secondary"),
    card("ส่งเสร็จเดือนนี้", f.number(v.done ?? 0), "check-circle", "success"),
  ],
  time: (v, f) => [
    card("ชั่วโมงรวม 30 วัน", `${f.number(v.hours ?? 0)} ชม.`, "clock-circle", "primary", `${f.number(v.entries ?? 0)} รายการ`),
    card("ล่วงเวลา (OT)", `${f.number(v.overtime ?? 0)} ชม.`, "alarm", "warning", "ส่วนที่เกิน 8 ชม. ต่อครั้ง"),
    card("กำลังทำงานอยู่", f.number(v.working ?? 0), "user-check", "success"),
  ],
  activity: (v, f) => [
    card("บันทึกทั้งหมด", f.number(v.total ?? 0), "history", "primary"),
    card("24 ชั่วโมงล่าสุด", f.number(v.day ?? 0), "pulse-2", "secondary"),
    card("ผู้ใช้ที่ใช้งาน 7 วัน", f.number(v.users ?? 0), "users-group-two-rounded", "success"),
  ],
  warehouse: (v, f) => [
    card("เตรียมของ 3 วัน", f.number(v.preparing ?? 0), "box-minimalistic", "primary", "งานยืนยันแล้ว"),
    card("อยู่นอกคลัง", f.number(v.out ?? 0), "garage", "secondary", "ชิ้นที่ยังไม่คืน"),
    card("ค้างคืนเกินกำหนด", f.number(v.overdue ?? 0), "clock-circle", alertTone(v.overdue), "ชิ้น"),
    card("ซ่อม / ใช้ไม่ได้", f.number(v.broken ?? 0), "sledgehammer", v.broken ? "warning" : "success", "ยูนิต"),
  ],
};
