import type {
  EquipmentStatus,
  InvoiceStatus,
  ProjectStatus,
  Role,
} from "@rentflow/shared";

/** Prisma Decimal fields are serialized as strings by the API. */
export type Money = number | string;
/** DAILY: the rate is per day with the multi-day multiplier. FLAT: one price per booking. */
export type RateType = "DAILY" | "FLAT";

export interface Customer {
  id: string;
  name: string;
  type: "COMPANY" | "PERSON";
  taxId: string | null;
  contact: string | null;
  email: string | null;
  phone: string | null;
  address: string | null;
  province: string | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
  group?: string | null;
  creditDays: number;
  creditLimit: Money | null;
  discountPercent: Money;
}

export interface Supplier {
  id: string;
  name: string;
  contact: string | null;
  email: string | null;
  phone: string | null;
  /** Present on the /suppliers module (the catalog embed may omit them). */
  address?: string | null;
  notes?: string | null;
  createdAt?: string;
  updatedAt?: string;
  _count?: { equipment: number };
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  icon: string | null;
}

export interface Warehouse {
  id: string;
  name: string;
  code: string;
  location: string | null;
  province: string | null;
  manager: string | null;
  phone: string | null;
  isActive: boolean;
  _count?: { units: number };
}

export interface EquipmentUnit {
  id: string;
  serialNumber: string;
  equipmentId: string;
  status: EquipmentStatus;
  warehouseId: string | null;
  warehouse?: { id: string; name: string; code: string } | null;
  qrCode: string | null;
  rfidTag: string | null;
  conditionPercent: number | null;
  notes: string | null;
}

export interface MaintenanceLog {
  id: string;
  equipmentId: string;
  unitId: string | null;
  type: "PREVENTIVE" | "REPAIR" | "CALIBRATION";
  status: "OPEN" | "IN_PROGRESS" | "DONE";
  description: string;
  reportedBy: string | null;
  assignedTo: string | null;
  cost: Money | null;
  startedAt: string | null;
  finishedAt: string | null;
  createdAt: string;
}

export interface Equipment {
  id: string;
  sku: string;
  name: string;
  brand: string;
  model: string;
  category: string;
  description: string | null;
  /** Product attributes, the same on every condition of a product. */
  spec: EquipmentAttribute[] | null;
  subcategory: string | null;
  dailyRate: Money;
  promoRate: Money | null;
  rateType: RateType;
  /** URL name of the product, on its top-level equipment only. */
  slug: string | null;
  weeklyRate: Money | null;
  monthlyRate: Money | null;
  replacementValue: Money | null;
  imageUrl: string | null;
  conditionPercent: number | null;
  parentId: string | null;
  totalQty: number;
  availableQty: number;
  status: EquipmentStatus;
  supplierId: string | null;
  categoryId: string | null;
  createdAt: string;
  updatedAt: string;
  supplier?: Supplier | null;
  categoryRef?: Category | null;
  /** Cover only in lists; every photo on the detail page. */
  images?: EquipmentImage[];
  /** Other conditions of the product, when asked for with rootOnly or on the detail page. */
  variants?: EquipmentVariant[];
}

export interface EquipmentAttribute {
  name: string;
  value: string;
}

export interface EquipmentOptions {
  brands: string[];
  models: string[];
  categories: string[];
  /** Subcategories already used, by category. */
  subcategories: Record<string, string[]>;
  attributes: string[];
}

export interface EquipmentImage {
  id: string;
  contentType: string;
  sizeBytes: number;
  sortOrder: number;
}

/** One condition of a product, as listed under its parent (equipment.controller `variantFields`). */
export interface EquipmentVariant {
  id: string;
  sku: string;
  name: string;
  conditionPercent: number | null;
  dailyRate: Money;
  promoRate: Money | null;
  rateType: RateType;
  totalQty: number;
  availableQty: number;
  status: EquipmentStatus;
  imageUrl: string | null;
  images: EquipmentImage[];
}

export interface EquipmentDetail extends Equipment {
  units: EquipmentUnit[];
  maintenanceLogs: MaintenanceLog[];
  images: EquipmentImage[];
  /** For a condition variant: its parent with every condition of the product. */
  parent: (EquipmentVariant & { variants: EquipmentVariant[] }) | null;
  variants: EquipmentVariant[];
}

export interface ProjectManager {
  id: string;
  name: string;
}

export interface Project {
  id: string;
  code: string;
  name: string;
  customerId: string;
  managerId: string | null;
  venue: string | null;
  province: string | null;
  startDate: string;
  endDate: string;
  status: ProjectStatus;
  /** Only present for finance roles (OWNER / FINANCE / PROJECT_MANAGER). */
  budget?: Money | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
  customer: Customer;
  manager: ProjectManager | null;
  _count?: { reservations: number; invoices?: number };
}

export interface Reservation {
  id: string;
  projectId: string;
  equipmentId: string;
  qty: number;
  startDate: string;
  endDate: string;
  status: "RESERVED" | "OUT" | "RETURNED" | "CANCELLED";
  notes: string | null;
  /** The API includes the full equipment record on project reservations. */
  equipment: Equipment;
}

export interface Contract {
  id: string;
  number: string;
  title: string;
  status: string;
  startDate: string;
  endDate: string;
  total: Money;
}

export interface ProjectAssignment {
  id: string;
  role: string | null;
  status: "PENDING" | "ACCEPTED" | "DECLINED";
  startDate: string;
  endDate: string;
  user: { id: string; name: string };
}

export interface ProjectInvoice {
  id: string;
  number: string;
  status: InvoiceStatus;
  total: Money;
  paid: Money;
  dueDate: string;
}

export interface ProjectDetail extends Project {
  reservations: Reservation[];
  contracts: Contract[];
  /** Only present for finance roles. */
  invoices?: ProjectInvoice[];
  quotations: ProjectQuotation[];
  assignments: ProjectAssignment[];
  trips: ProjectTrip[];
  milestones: Partial<Record<MilestoneKey, string>> | null;
  warehouseStage: string;
}

export type MilestoneKey = "prepareAt" | "deliverAt" | "setupAt" | "startAt" | "endAt" | "teardownAt" | "returnAt";

export interface ProjectQuotation {
  id: string;
  number: string;
  title: string;
  status: string;
  total: Money;
}

export interface ProjectTrip {
  id: string;
  type: "DELIVERY" | "RETURN";
  scheduledAt: string;
  from: string;
  to: string;
  status: string;
  vehicle: { plate: string; name: string };
}

export interface ProjectPricing {
  lines: { equipmentId: string; days: number; multiplier: number; dailyRate: number; rateType: RateType; unitPrice: number; discountPercent: number; quantity: number; total: number }[];
  regular: number;
  total: number;
  discountPercent: number;
}

export interface ProjectFinanceSummary {
  estimate: number; quoted: number; invoiced: number; paid: number; outstanding: number;
  revenue: number; beforeVat: number; profit: number; margin: number;
  costs: { labour: number; transport: number; subrental: number; other: number; total: number };
  quotations: ProjectQuotation[];
  invoices: ProjectInvoice[];
  payments: { id: string; amount: Money; method: string; reference: string | null; paidAt: string; invoice: { id: string; number: string } }[];
  expenses: { id: string; category: string; description: string; amount: Money; spentAt: string }[];
}

export interface StockItem {
  equipment: { id: string; name: string; sku: string; category: string };
  total: number;
  byStatus: Record<string, number>;
}

export interface InventoryStock {
  items: StockItem[];
  totalUnits: number;
}

export interface StockMove {
  id: string;
  type: "IN" | "OUT" | "TRANSFER" | "ADJUST";
  equipmentId: string;
  unitId: string | null;
  warehouseId: string;
  qty: number;
  projectId: string | null;
  reference: string | null;
  notes: string | null;
  createdBy: string | null;
  createdAt: string;
  warehouse?: { name: string; code: string };
}

export interface Payment {
  id: string;
  invoiceId: string;
  requestId?: string | null;
  amount: Money;
  method: "TRANSFER" | "CASH" | "CARD" | "QR";
  reference: string | null;
  paidAt: string;
  notes: string | null;
}

export interface Invoice {
  id: string;
  number: string;
  projectId: string | null;
  customerId: string;
  status: InvoiceStatus;
  issueDate: string;
  dueDate: string;
  subtotal: Money;
  vat: Money;
  total: Money;
  paid: Money;
  items: unknown;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
  customer: { id: string; name: string };
  project: { id: string; code: string; name: string } | null;
}

export interface InvoiceDetail extends Invoice {
  customer: Customer;
  project: Project | null;
  payments: Payment[];
}

export interface InvoiceSummary {
  outstanding: number;
  overdue: number;
  paidTotal: number;
}

export interface User {
  id: string;
  email: string;
  name: string;
  role: Role;
  phone: string | null;
  isActive: boolean;
}

export interface DashboardStats {
  revenueThisMonth?: number;
  revenueLastMonth?: number;
  receivables?: number;
  overdue?: number;
  equipmentOut: number;
  equipmentTotal: number;
  equipmentAvailable: number;
  equipmentMaintenance: number;
  activeProjects: number;
  upcomingJobs: number;
}

export interface RevenueMonth {
  month: string;
  value: number;
  paid: number;
}

/** A project starting within the next 14 days (dashboard "upcoming jobs"). */
export interface UpcomingJob {
  id: string;
  code: string;
  name: string;
  startDate: string;
  endDate: string;
  status: ProjectStatus;
  customer: { id: string; name: string };
}

export interface Paginated<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

export interface ProjectQuery {
  page?: number;
  pageSize?: number;
  search?: string;
  status?: string;
}

export interface EquipmentQuery {
  page?: number;
  pageSize?: number;
  search?: string;
  category?: string;
  status?: string;
  /** List each product once, with its other conditions under `variants`. */
  rootOnly?: boolean;
}

export interface InvoiceQuery {
  page?: number;
  pageSize?: number;
  status?: string;
  search?: string;
}

export interface CustomerQuery {
  page?: number;
  pageSize?: number;
  search?: string;
}

// ── Rentals (bookings) ────────────────────────────────────────
/**
 * A rental booking. The rentals controller includes a *slim* equipment and
 * project (id/sku/name and id/code/name) plus the assigned units, which is
 * different from the full `Reservation` shape embedded in project details.
 */
export interface Rental {
  id: string;
  projectId: string;
  equipmentId: string;
  qty: number;
  startDate: string;
  endDate: string;
  status: "RESERVED" | "OUT" | "RETURNED" | "CANCELLED";
  notes: string | null;
  createdAt: string;
  updatedAt: string;
  equipment: { id: string; sku: string; name: string };
  project: { id: string; code: string; name: string };
  units: Array<{
    id: string;
    reservationId: string;
    unitId: string;
    outAt: string | null;
    returnedAt: string | null;
    conditionOut: string | null;
    conditionIn: string | null;
    unit: { id: string; serialNumber: string };
  }>;
}

export interface RentalQuery {
  page?: number;
  pageSize?: number;
  projectId?: string;
  equipmentId?: string;
  status?: string;
}

export interface RentalAvailability {
  availableQty: number;
}

// ── Quotations ────────────────────────────────────────────────
export type QuotationStatus =
  | "DRAFT"
  | "SENT"
  | "ACCEPTED"
  | "REJECTED"
  | "EXPIRED";

export interface Quotation {
  id: string;
  number: string;
  title: string;
  status: QuotationStatus;
  total: Money;
  customerId: string;
  projectId: string | null;
  validUntil: string | null;
  items: unknown;
  discount: Money;
  shippingFee: Money;
  depositPercent: number;
  shippingMethod: string | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
  project: { id: string; code: string; name: string } | null;
  customer: { id: string; name: string };
}

export interface QuotationQuery {
  page?: number;
  pageSize?: number;
  projectId?: string;
  customerId?: string;
  status?: string;
  search?: string;
}

// ── Contracts ─────────────────────────────────────────────────
// Named `RentalContract` to avoid clashing with the lightweight `Contract`
// summary embedded in project details.
export type ContractStatus = "DRAFT" | "ACTIVE" | "COMPLETED" | "TERMINATED";

export interface RentalContract {
  id: string;
  number: string;
  title: string;
  status: ContractStatus;
  total: Money;
  projectId: string;
  startDate: string;
  endDate: string;
  terms: string | null;
  fileUrl: string | null;
  createdAt: string;
  updatedAt: string;
  project: { id: string; code: string; name: string };
  deposit?: Money;
  securityDeposit?: Money;
  acceptedBy?: string | null;
  acceptedAt?: string | null;
}

export interface RentalContractQuery {
  page?: number;
  pageSize?: number;
  projectId?: string;
  status?: string;
  search?: string;
}

// ── Operations module contracts ────────────────────────────────
/**
 * The operations controllers (tasks, suppliers, subrentals, maintenance,
 * inspections, team, transport, time, activity, inventory/units) return
 * *plain arrays* (Prisma `findMany` with `paging(page, "50")`), not the
 * `{items,total,page,pageSize}` envelope used by the older modules. List
 * endpoints accept only a `page` query; filtering/searching happens
 * client-side in `OperationsTable`.
 */

export type TaskStatus = "OPEN" | "IN_PROGRESS" | "DONE";

export interface Task {
  id: string;
  title: string;
  description: string | null;
  status: TaskStatus;
  dueAt: string | null;
  createdById: string;
  assigneeId: string | null;
  createdAt: string;
  updatedAt: string;
  assignee: { id: string; name: string } | null;
  createdBy: { id: string; name: string };
}

export type MaintenanceType = "PREVENTIVE" | "REPAIR" | "CALIBRATION";

/** List-row shape from /maintenance (embeds equipment + unit). */
export interface MaintenanceEntry {
  id: string;
  equipmentId: string;
  unitId: string | null;
  type: MaintenanceType;
  status: "OPEN" | "IN_PROGRESS" | "DONE";
  description: string;
  reportedBy: string | null;
  assignedTo: string | null;
  cost: Money | null;
  startedAt: string | null;
  finishedAt: string | null;
  createdAt: string;
  updatedAt: string;
  equipment: { id: string; sku: string; name: string };
  unit: { id: string; serialNumber: string } | null;
}

export type InspectionType = "OUT" | "IN" | "PERIODIC";
export type InspectionResult = "PASS" | "FAIL" | "NOTE";

/** Append-only: /inspections supports GET (list) and POST (create) only. */
export interface Inspection {
  id: string;
  equipmentId: string;
  unitId: string | null;
  type: InspectionType;
  result: InspectionResult;
  checklist: unknown | null;
  inspectedBy: string | null;
  notes: string | null;
  createdAt: string;
  equipment: { id: string; sku: string; name: string };
}

export type CrewRole = "CREW" | "DRIVER" | "TECHNICIAN";

export interface CrewAssignment {
  id: string;
  projectId: string;
  userId: string;
  role: CrewRole | null;
  startDate: string;
  endDate: string;
  notes: string | null;
  project: { id: string; code: string; name: string };
  user: { id: string; name: string };
}

export type VehicleType = "TRUCK" | "VAN" | "CAR" | "OTHER";
export type TripType = "DELIVERY" | "RETURN";
export type TripStatus = "SCHEDULED" | "IN_PROGRESS" | "DONE" | "CANCELLED";

/** GET /transport/vehicles returns active vehicles (no driver/isActive). */
export interface Vehicle {
  id: string;
  plate: string;
  name: string;
  type: VehicleType;
  capacity: string | null;
}

/** GET /transport embeds the vehicle; the project id is write-only here. */
export interface TransportTrip {
  id: string;
  vehicleId: string;
  projectId: string | null;
  type: TripType;
  scheduledAt: string;
  from: string;
  to: string;
  status: TripStatus;
  notes: string | null;
  vehicle: { id: string; plate: string; name: string };
}

export interface TimeLog {
  id: string;
  userId: string;
  projectId: string | null;
  clockIn: string;
  clockOut: string | null;
  notes: string | null;
  user: { id: string; name: string };
  project: { id: string; code: string; name: string } | null;
}

/** GET /subrentals embeds the supplier; the project id is write-only here. */
export interface Subrental {
  id: string;
  supplierId: string | null;
  equipmentName: string;
  qty: number;
  rate: Money;
  startDate: string;
  endDate: string;
  projectId: string | null;
  status: SubrentalStatus;
  notes: string | null;
  supplier: { id: string; name: string } | null;
}

export type SubrentalStatus = "ACTIVE" | "RETURNED" | "CANCELLED";

/** GET /activity (OWNER only) — written by the ActivityInterceptor. */
export interface ActivityEntry {
  id: string;
  action: string;
  entity: string | null;
  entityId: string | null;
  createdAt: string;
  user: { id: string; name: string } | null;
}

/** Row shape of GET /inventory/units (operations.service `unitFields`). */
export interface UnitRecord {
  id: string;
  equipmentId: string;
  warehouseId: string | null;
  serialNumber: string;
  status: EquipmentStatus;
  qrCode: string | null;
  rfidTag: string | null;
  conditionPercent: number | null;
  equipment: { id: string; sku: string; name: string };
  warehouse: { id: string; name: string } | null;
}

/** GET /workspace/search hit. */
export interface WorkspaceSearchHit {
  id: string;
  type: "projects" | "equipment" | "customers" | "invoices";
  label: string;
  detail?: string;
}

export type { EquipmentStatus, InvoiceStatus, ProjectStatus, Role };
