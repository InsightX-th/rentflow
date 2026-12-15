export type OperationValue = string | number | boolean | null;
export type OperationRecord = { id: string; [key: string]: unknown };
export type OperationOption = { label: string; value: string };

export interface OperationField {
  key: string;
  label: string;
  type?: "number" | "date" | "datetime-local" | "textarea" | "email";
  required?: boolean;
  readonlyOnEdit?: boolean;
  options?: readonly OperationOption[];
  source?: string;
  parent?: string;
  privileged?: boolean;
}

export interface OperationColumn {
  key: string;
  label: string;
  type?: "date" | "status";
}

export interface OperationConfig {
  title: string;
  resource: string;
  endpoint: string;
  columns: readonly OperationColumn[];
  fields?: readonly OperationField[];
  allowDelete?: boolean;
  createOnly?: boolean;
}

export const operationLabels: Record<string, string> = {
  OPEN: "เปิด", IN_PROGRESS: "กำลังดำเนินการ", DONE: "เสร็จแล้ว", ACTIVE: "อยู่ระหว่างเช่า",
  RETURNED: "คืนแล้ว", CANCELLED: "ยกเลิก", PREVENTIVE: "บำรุงรักษา", REPAIR: "ซ่อม", CALIBRATION: "ปรับเทียบ",
  OUT: "ออกงาน", IN: "รับคืน", PERIODIC: "ตามรอบ", PASS: "ผ่าน", FAIL: "ไม่ผ่าน", NOTE: "มีข้อสังเกต",
  CREW: "ทีมงาน", DRIVER: "คนขับ", TECHNICIAN: "ช่างเทคนิค", DELIVERY: "ส่งอุปกรณ์", RETURN: "รับอุปกรณ์กลับ",
  SCHEDULED: "นัดหมายแล้ว", TRUCK: "รถบรรทุก", VAN: "รถตู้", CAR: "รถยนต์", OTHER: "อื่น ๆ",
  AVAILABLE: "พร้อมใช้", RESERVED: "จองแล้ว", MAINTENANCE: "ซ่อมบำรุง", RETIRED: "ปลดระวาง",
  CREATE: "สร้าง", UPDATE: "แก้ไข", DELETE: "ลบ", USER: "ผู้ใช้",
};

const choices = (...values: string[]): OperationOption[] => values.map(value => ({ value, label: operationLabels[value] ?? value }));
const text = (key: string, label: string, required = false): OperationField => ({ key, label, required });
const note = (key = "notes", label = "หมายเหตุ", required = false): OperationField => ({ key, label, required, type: "textarea" });
const select = (key: string, label: string, options: OperationOption[]): OperationField => ({ key, label, required: true, options });
const source = (key: string, label: string, endpoint: string, required = false): OperationField => ({ key, label, source: endpoint, required });
const date = (key: string, label: string, required = false): OperationField => ({ key, label, type: "datetime-local", required });
const status = { key: "status", label: "สถานะ", type: "status" } as const;
const startDate = date("startDate", "เริ่ม", true);
const endDate = date("endDate", "สิ้นสุด", true);
const project = source("projectId", "โปรเจกต์", "projects");
const equipment = source("equipmentId", "อุปกรณ์", "equipment", true);
const unit = { ...source("unitId", "หมายเลขประจำเครื่อง", "inventory/units"), parent: "equipmentId" };
const dates = [{ key: "startDate", label: "เริ่ม", type: "date" }, { key: "endDate", label: "สิ้นสุด", type: "date" }] as const;

export const operations: Record<string, OperationConfig> = {
  tasks: {
    title: "งานและการแจ้งเตือน", resource: "tasks", endpoint: "tasks", allowDelete: true,
    columns: [{ key: "title", label: "งาน" }, { key: "assignee.name", label: "ผู้รับผิดชอบ" }, { key: "dueAt", label: "กำหนดส่ง", type: "date" }, status],
    fields: [
      text("title", "ชื่องาน", true), note("description", "รายละเอียด"), date("dueAt", "กำหนดส่ง"),
      { ...source("assigneeId", "ผู้รับผิดชอบ", "tasks/assignees"), privileged: true },
      select("status", "สถานะ", choices("OPEN", "IN_PROGRESS", "DONE")),
    ],
  },
  suppliers: {
    title: "ซัพพลายเออร์", resource: "suppliers", endpoint: "suppliers", allowDelete: true,
    columns: [{ key: "name", label: "ชื่อ" }, { key: "contact", label: "ผู้ติดต่อ" }, { key: "email", label: "อีเมล" }, { key: "phone", label: "โทรศัพท์" }],
    fields: [text("name", "ชื่อ", true), text("contact", "ผู้ติดต่อ"), { key: "email", label: "อีเมล", type: "email" }, text("phone", "โทรศัพท์"), text("address", "ที่อยู่"), note()],
  },
  subrentals: {
    title: "เช่าช่วง", resource: "subrentals", endpoint: "subrentals",
    columns: [{ key: "equipmentName", label: "อุปกรณ์" }, { key: "supplier.name", label: "ซัพพลายเออร์" }, { key: "qty", label: "จำนวน" }, ...dates, status],
    fields: [
      text("equipmentName", "ชื่ออุปกรณ์", true), source("supplierId", "ซัพพลายเออร์", "suppliers"), project,
      { key: "qty", label: "จำนวน", type: "number", required: true }, { key: "rate", label: "อัตราค่าเช่า (บาท)", type: "number", required: true },
      startDate, endDate, select("status", "สถานะ", choices("ACTIVE", "RETURNED", "CANCELLED")), note(),
    ],
  },
  maintenance: {
    title: "ซ่อมบำรุง", resource: "maintenance", endpoint: "maintenance",
    columns: [{ key: "equipment.name", label: "อุปกรณ์" }, { key: "unit.serialNumber", label: "หมายเลขประจำเครื่อง" }, { key: "description", label: "รายละเอียด" }, status],
    fields: [
      { ...equipment, readonlyOnEdit: true }, { ...unit, readonlyOnEdit: true },
      select("type", "ประเภทงาน", choices("PREVENTIVE", "REPAIR", "CALIBRATION")),
      note("description", "รายละเอียด", true), select("status", "สถานะ", choices("OPEN", "IN_PROGRESS", "DONE")),
      { key: "cost", label: "ค่าใช้จ่าย (บาท)", type: "number" },
    ],
  },
  inspections: {
    title: "ตรวจสภาพ", resource: "inspections", endpoint: "inspections", createOnly: true,
    columns: [{ key: "equipment.name", label: "อุปกรณ์" }, { key: "type", label: "ประเภท", type: "status" }, { key: "result", label: "ผลตรวจ", type: "status" }, { key: "notes", label: "หมายเหตุ" }, { key: "createdAt", label: "เวลาตรวจ", type: "date" }],
    fields: [
      equipment, unit, select("type", "ประเภท", choices("OUT", "IN", "PERIODIC")),
      select("result", "ผลตรวจ", choices("PASS", "FAIL", "NOTE")), note(),
    ],
  },
  crew: {
    title: "ตารางทีมงาน", resource: "team", endpoint: "team", allowDelete: true,
    columns: [{ key: "user.name", label: "ทีมงาน" }, { key: "project.name", label: "โปรเจกต์" }, { key: "role", label: "หน้าที่", type: "status" }, ...dates],
    fields: [
      { ...project, required: true }, source("userId", "สมาชิก", "team/members", true),
      select("role", "หน้าที่", choices("CREW", "DRIVER", "TECHNICIAN")), startDate, endDate, note(),
    ],
  },
  transport: {
    title: "รอบขนส่ง", resource: "transport", endpoint: "transport",
    columns: [{ key: "vehicle.plate", label: "ทะเบียนรถ" }, { key: "from", label: "ต้นทาง" }, { key: "to", label: "ปลายทาง" }, { key: "scheduledAt", label: "นัดหมาย", type: "date" }, status],
    fields: [
      source("vehicleId", "รถ", "transport/vehicles", true), project, select("type", "ประเภท", choices("DELIVERY", "RETURN")),
      date("scheduledAt", "วันและเวลานัดหมาย", true), text("from", "ต้นทาง", true), text("to", "ปลายทาง", true),
      select("status", "สถานะ", choices("SCHEDULED", "IN_PROGRESS", "DONE", "CANCELLED")), note(),
    ],
  },
  vehicles: {
    title: "รถขนส่ง", resource: "transport", endpoint: "transport/vehicles",
    columns: [{ key: "plate", label: "ทะเบียนรถ" }, { key: "name", label: "ชื่อรถ" }, { key: "type", label: "ประเภท", type: "status" }, { key: "capacity", label: "ความจุ" }],
    fields: [text("plate", "ทะเบียนรถ", true), text("name", "ชื่อรถ", true), select("type", "ประเภท", choices("TRUCK", "VAN", "CAR", "OTHER")), text("capacity", "ความจุ")],
  },
  audit: {
    title: "ประวัติกิจกรรม", resource: "activity", endpoint: "activity",
    columns: [{ key: "createdAt", label: "เวลา", type: "date" }, { key: "user.name", label: "ผู้ทำรายการ" }, { key: "action", label: "การกระทำ", type: "status" }, { key: "entity", label: "ประเภทข้อมูล", type: "status" }, { key: "entityId", label: "รหัสรายการ" }],
  },
  time: {
    title: "บันทึกเวลาทำงาน", resource: "time", endpoint: "time",
    columns: [{ key: "user.name", label: "ผู้ปฏิบัติงาน" }, { key: "project.name", label: "โปรเจกต์" }, { key: "clockIn", label: "เข้างาน", type: "date" }, { key: "clockOut", label: "ออกงาน", type: "date" }, { key: "notes", label: "หมายเหตุ" }],
  },
};
