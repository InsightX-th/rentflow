const listPrice = "มูลค่าเช่าคิดจากราคาตั้งตามกฎราคาหลายวัน ไม่รวมส่วนลด นับทั้งช่วงของการจองที่คาบเกี่ยวกับช่วงที่เลือก";

export interface ReportInfo {
  value: string;
  label: string;
  /** How things are now; a date range does not apply. */
  snapshot?: boolean;
  note?: string;
}

/** Same names on the screen and on the document. */
export const REPORTS: readonly ReportInfo[] = [
  { value: "revenue", label: "รายได้รายเดือน" },
  { value: "customers", label: "รายได้ตามลูกค้า" },
  { value: "categories", label: "รายได้ตามหมวดอุปกรณ์", note: listPrice },
  { value: "utilization", label: "อัตราการใช้งาน" },
  { value: "popular", label: "เช่ามาก / น้อยที่สุด", note: listPrice },
  { value: "roi", label: "ROI อุปกรณ์", note: `${listPrice} · อุปกรณ์ที่ไม่ได้ใส่มูลค่าทดแทนจะคิดผลตอบแทนไม่ได้` },
  { value: "profit", label: "กำไรโปรเจกต์", note: "นับโปรเจกต์ที่เริ่มในช่วงนี้ รายได้มาจากใบแจ้งหนี้ที่ส่งแล้ว" },
  { value: "receivables", label: "ลูกหนี้ค้างชำระ", snapshot: true },
  { value: "maintenance", label: "ค่าซ่อมบำรุง" },
  { value: "subrentals", label: "ค่าเช่าช่วง" },
  { value: "labour", label: "ค่าแรงทีมงาน" },
  { value: "stock", label: "สต็อกตามคลัง", snapshot: true, note: "นับเฉพาะเครื่องที่ลงทะเบียนรายชิ้น" },
];
