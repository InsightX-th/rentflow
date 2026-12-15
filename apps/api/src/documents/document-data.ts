import { Prisma, type CompanyProfile, type Customer } from "@prisma/client";
import { unitCode } from "../operations/unit-code";
import { bahtText } from "./baht-text";
import { toParagraphs, type RentalQuotationDocument } from "./rental-quotation.html";

type Amount = Prisma.Decimal.Value;
interface Period { startDate: Date; endDate: Date }
interface ProjectRef extends Period { code: string }

const DAY = 86_400_000;
const dateFormat = new Intl.DateTimeFormat("th-TH", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Bangkok" });
const dash = (value: string | null | undefined) => value?.trim() || "-";
const date = (value: Date) => dateFormat.format(value);
const range = (period: Period | null | undefined) => period ? `${date(period.startDate)} - ${date(period.endDate)}` : "-";
const money = (value: Amount) => new Prisma.Decimal(value).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
const net = (value: Amount) => ({ netAmount: money(value), netText: bahtText(new Prisma.Decimal(value).toFixed(2)) });
const isRecord = (value: unknown): value is Record<string, unknown> => Boolean(value) && typeof value === "object" && !Array.isArray(value);
const numeric = (value: unknown) => {
  if (typeof value !== "number" && typeof value !== "string") return null;
  return /^-?\d+(?:\.\d+)?$/.test(String(value)) ? new Prisma.Decimal(value) : null;
};

/** Line items are free-form JSON, so accept the key names used across the app. */
const lineItems = (items: unknown): RentalQuotationDocument["items"] => {
  const list: unknown[] = Array.isArray(items) ? items : isRecord(items) && Array.isArray(items.items) ? items.items : [];
  return list.filter(isRecord).map((item) => {
    const quantity = numeric(item.quantity ?? item.qty);
    const unitPrice = numeric(item.unitPrice ?? item.price ?? item.rate);
    const total = numeric(item.amount ?? item.total) ?? (quantity && unitPrice ? quantity.mul(unitPrice) : null);
    return {
      name: String(item.description ?? item.name ?? item.title ?? "-"), variant: "", detail: "",
      quantity: quantity ? quantity.toString() : "-", unitPrice: unitPrice ? money(unitPrice) : "-",
      discount: "-", total: total ? money(total) : "-",
    };
  });
};

/** Short notes stay beside the totals; long ones flow across pages instead of being clipped. */
const noteBlocks = (notes: string | null): Pick<RentalQuotationDocument, "notes" | "terms"> => {
  const paragraphs = toParagraphs(notes ?? "");
  return paragraphs.length <= 6 && (notes?.length ?? 0) <= 600
    ? { notes: paragraphs, terms: null }
    : { notes: [], terms: { title: "หมายเหตุ", paragraphs } };
};

const base = (company: CompanyProfile | null, customer: Customer) => ({
  company: {
    name: dash(company?.nameTh || company?.nameEn), phone: dash(company?.phone), website: dash(company?.website),
    address: dash(company?.address),
    taxId: dash(company?.taxId) + (company?.branch ? ` (${company.branch})` : ""),
  },
  logo: company?.logo ?? null,
  banks: Array.isArray(company?.banks)
    ? (company.banks as unknown[]).filter(isRecord).map((bank) => ({ name: String(bank.name ?? ""), account: String(bank.account ?? "") }))
    : [],
  customer: {
    name: customer.name, billingName: null, address: dash([customer.address, customer.province].filter(Boolean).join(" ")),
    phone: dash(customer.phone), email: dash(customer.email), taxId: customer.taxId ?? "",
  },
  shippingMethod: "-", validity: null, orderNumber: null, payment: null, notes: [], terms: null, checks: null,
} satisfies Partial<RentalQuotationDocument>);

export const quotationDocument = (
  company: CompanyProfile | null,
  quotation: Prisma.QuotationGetPayload<{ include: { customer: true } }> & { project: ProjectRef | null },
): RentalQuotationDocument => ({
  ...base(company, quotation.customer), ...noteBlocks(quotation.notes), ...net(quotation.total),
  title: "ใบเสนอราคา", number: quotation.number, issuedAt: date(quotation.createdAt),
  validity: quotation.validUntil ? {
    days: Math.max(0, Math.ceil((quotation.validUntil.getTime() - quotation.createdAt.getTime()) / DAY)),
    expiresAt: date(quotation.validUntil),
  } : null,
  signs: ["ผู้เสนอราคา", "ผู้อนุมัติ"], orderNumber: quotation.project?.code ?? null, period: range(quotation.project),
  items: lineItems(quotation.items), summary: [{ label: "รวมเป็นเงิน", value: money(quotation.total) }],
});

export const contractDocument = (
  company: CompanyProfile | null,
  contract: Prisma.ContractGetPayload<{ include: { project: { include: { customer: true } } } }>,
): RentalQuotationDocument => ({
  ...base(company, contract.project.customer), ...net(contract.total),
  title: "สัญญาเช่าอุปกรณ์", number: contract.number, issuedAt: date(contract.createdAt),
  signs: ["ผู้ให้เช่า", "ผู้เช่า"], orderNumber: contract.project.code, period: range(contract),
  items: [{
    name: contract.title, variant: "", detail: contract.project.name, quantity: 1,
    unitPrice: money(contract.total), discount: "-", total: money(contract.total),
  }],
  summary: [
    { label: "มัดจำ", value: money(contract.deposit) },
    { label: "เงินประกัน", value: money(contract.securityDeposit), note: "คืนเมื่อส่งคืนอุปกรณ์ครบ" },
    { label: "มูลค่าสัญญา", value: money(contract.total) },
  ],
  notes: contract.acceptedAt ? [`ยอมรับสัญญาโดย ${dash(contract.acceptedBy)} เมื่อ ${date(contract.acceptedAt)}`] : [],
  terms: contract.terms?.trim() ? { title: "เงื่อนไขและข้อกำหนด", paragraphs: toParagraphs(contract.terms) } : null,
});

type InvoiceData = Prisma.InvoiceGetPayload<{ include: { customer: true; project: true } }>;

export const invoiceDocument = (company: CompanyProfile | null, invoice: InvoiceData): RentalQuotationDocument => ({
  ...base(company, invoice.customer), ...noteBlocks(invoice.notes), ...net(invoice.total),
  title: "ใบแจ้งหนี้", number: invoice.number, issuedAt: date(invoice.issueDate),
  signs: ["ผู้วางบิล", "ผู้รับวางบิล"], orderNumber: invoice.project?.code ?? null, period: range(invoice.project),
  items: lineItems(invoice.items),
  summary: [
    { label: "รวมเป็นเงิน", value: money(invoice.subtotal) },
    { label: "ภาษีมูลค่าเพิ่ม", value: money(invoice.vat) },
    { label: "ชำระแล้ว", value: money(invoice.paid) },
    { label: "คงเหลือ", value: money(invoice.total.minus(invoice.paid)), note: `ครบกำหนด ${date(invoice.dueDate)}` },
  ],
});

const methods: Readonly<Record<string, string>> = { TRANSFER: "โอนเงิน", CASH: "เงินสด", CARD: "บัตร", QR: "QR" };

export const receiptDocument = (
  company: CompanyProfile | null, invoice: InvoiceData,
  payment: Prisma.PaymentGetPayload<object>, sequence: number,
): RentalQuotationDocument => ({
  ...base(company, invoice.customer), ...noteBlocks(payment.notes), ...net(payment.amount),
  title: "ใบเสร็จรับเงิน", number: `RC-${invoice.number}-${sequence}`, issuedAt: date(payment.paidAt),
  signs: ["ผู้รับเงิน", "ผู้จ่ายเงิน"], orderNumber: invoice.project?.code ?? null, period: range(invoice.project),
  items: [{
    name: `รับชำระตามใบแจ้งหนี้ ${invoice.number}`, variant: "", detail: "", quantity: 1,
    unitPrice: money(payment.amount), discount: "-", total: money(payment.amount),
  }],
  summary: [{ label: "ยอดตามใบแจ้งหนี้", value: money(invoice.total) }],
  payment: { method: methods[payment.method] ?? payment.method, reference: payment.reference },
});

type ChecklistProject = Prisma.ProjectGetPayload<{ include: {
  customer: true; reservations: { include: { equipment: true; units: { include: { unit: true } } } };
} }>;

/** One row per serialised unit so each code can be ticked; the bulk remainder shares a row. */
export const checklistDocument = (company: CompanyProfile | null, project: ChecklistProject): RentalQuotationDocument => ({
  ...base(company, project.customer), netAmount: "", netText: "", summary: [],
  title: "ใบเช็กอุปกรณ์", number: `CL-${project.code}`, issuedAt: date(new Date()),
  signs: ["ผู้ส่งมอบ", "ผู้รับมอบ"], orderNumber: project.code, period: range(project),
  items: project.reservations.flatMap(({ equipment, units, qty }) => {
    const row = { name: equipment.name, variant: "", unitPrice: "", discount: "", total: "" };
    const bulk = qty - units.length;
    return [
      ...units.map(({ unit }) => ({ ...row, detail: unitCode(unit), quantity: 1 })),
      ...(bulk > 0 ? [{ ...row, detail: equipment.sku, quantity: bulk }] : []),
    ];
  }),
  checks: ["เบิกออก", "รับคืน"],
});
