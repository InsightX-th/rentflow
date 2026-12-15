// RentFlow shared domain types (used by web + api)

export type Role =
  | "OWNER"
  | "PROJECT_MANAGER"
  | "SALES"
  | "WAREHOUSE"
  | "TECHNICIAN"
  | "FINANCE"
  | "CREW";

export const ROLE_LABELS: Record<Role, string> = {
  OWNER: "เจ้าของ / ผู้ดูแลระบบ",
  PROJECT_MANAGER: "ผู้จัดการโปรเจกต์",
  SALES: "ฝ่ายขาย",
  WAREHOUSE: "เจ้าหน้าที่คลัง",
  TECHNICIAN: "ช่างเทคนิค",
  FINANCE: "ฝ่ายการเงิน",
  CREW: "ทีมงาน (Crew)",
};

export type ProjectStatus =
  | "DRAFT"
  | "CONFIRMED"
  | "IN_PROGRESS"
  | "COMPLETED"
  | "CANCELLED";

export const PROJECT_STATUS_LABELS: Record<ProjectStatus, string> = {
  DRAFT: "ร่าง",
  CONFIRMED: "ยืนยันแล้ว",
  IN_PROGRESS: "ออกงานอยู่",
  COMPLETED: "เสร็จสิ้น",
  CANCELLED: "ยกเลิก",
};

export type EquipmentStatus =
  | "AVAILABLE"
  | "RESERVED"
  | "OUT"
  | "MAINTENANCE"
  | "RETIRED";

export const EQUIPMENT_STATUS_LABELS: Record<EquipmentStatus, string> = {
  AVAILABLE: "พร้อมให้เช่า",
  RESERVED: "จองแล้ว",
  OUT: "ออกงานอยู่",
  MAINTENANCE: "ซ่อมบำรุง",
  RETIRED: "ปลดระวาง",
};

export type InvoiceStatus =
  | "DRAFT"
  | "SENT"
  | "PARTIAL"
  | "PAID"
  | "OVERDUE"
  | "CANCELLED";

export const INVOICE_STATUS_LABELS: Record<InvoiceStatus, string> = {
  DRAFT: "ร่าง",
  SENT: "ส่งแล้ว",
  PARTIAL: "ชำระบางส่วน",
  PAID: "ชำระครบ",
  OVERDUE: "เกินกำหนด",
  CANCELLED: "ยกเลิก",
};

export interface UserSummary {
  id: string;
  name: string;
  role: Role;
  email: string;
}

export interface EquipmentItem {
  id: string;
  sku: string;
  name: string;
  category: string;
  brand: string;
  model: string;
  status: EquipmentStatus;
  totalQty: number;
  availableQty: number;
  dailyRate: number;
  serialPrefix?: string;
}

export interface ProjectItem {
  id: string;
  code: string;
  name: string;
  customer: string;
  venue: string;
  province: string;
  startDate: string;
  endDate: string;
  status: ProjectStatus;
  equipmentCount: number;
  value: number;
}

export interface InvoiceItem {
  id: string;
  number: string;
  project: string;
  customer: string;
  amount: number;
  paid: number;
  dueDate: string;
  status: InvoiceStatus;
}

export interface DashboardStats {
  revenueThisMonth: number;
  revenueLastMonth: number;
  receivables: number;
  overdue: number;
  equipmentOut: number;
  equipmentTotal: number;
  equipmentAvailable: number;
  equipmentMaintenance: number;
  activeProjects: number;
  upcomingJobs: number;
}

export interface Paginated<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

export interface ApiError {
  statusCode: number;
  message: string;
}
export * from "./clean-text";
export * from "./quotation";
