import { Prisma, type CompanyProfile, type Customer } from "@prisma/client";
import { quotationAmounts, VAT_PERCENT } from "@rentflow/shared";
import { canAccess, type Subject } from "../auth/permissions";
import { unitCode } from "../operations/unit-code";
import { bahtText } from "./baht-text";
import { toParagraphs, type RentalQuotationDocument } from "./rental-quotation.html";

type Amount = Prisma.Decimal.Value;
interface Period { startDate: Date; endDate: Date }
interface ProjectRef extends Period { code: string }

const DAY = 86_400_000;
const shortDateFormat = new Intl.DateTimeFormat("th-TH", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "Asia/Bangkok" });
const dateFormat = new Intl.DateTimeFormat("th-TH", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Bangkok" });
const dash = (value: string | null | undefined) => value?.trim() || "-";
const date = (value: Date) => dateFormat.format(value);
const shortDate = (value: Date) => shortDateFormat.format(value);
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
      name: String(item.description ?? item.name ?? item.title ?? "-"), variant: String(item.variant ?? ""), detail: String(item.detail ?? ""),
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

export const letterhead = (company: CompanyProfile | null) => ({
  company: {
    name: dash(company?.nameTh || company?.nameEn), phone: dash(company?.phone), website: dash(company?.website),
    address: dash(company?.address),
    taxId: dash(company?.taxId) + (company?.branch ? ` (${company.branch})` : ""),
  },
  logo: company?.logo ?? null,
});

export const documentCustomer = (customer: Customer, viewer: Subject): Customer =>
  canAccess(viewer, "/api/customers", "GET") ? customer
    : { ...customer, address: null, province: null, phone: null, email: null, taxId: null };

const base = (company: CompanyProfile | null, customer: Customer) => ({
  ...letterhead(company),
  banks: Array.isArray(company?.banks)
    ? (company.banks as unknown[]).filter(isRecord).map((bank) => ({ name: String(bank.name ?? ""), account: String(bank.account ?? ""), logo: typeof bank.logo === "string" ? bank.logo : null }))
    : [],
  customer: {
    name: customer.name, billingName: null, address: dash([customer.address, customer.province].filter(Boolean).join(" ")),
    phone: dash(customer.phone), email: dash(customer.email), taxId: customer.taxId ?? "",
  },
  shippingMethod: "-", validity: null, orderNumber: null, payment: null, notes: [], terms: null, checks: null,
} satisfies Partial<RentalQuotationDocument>);

/** Lines whose quantity and price are numbers; null when any stored line is free-form. */
export const pricedLines = (items: unknown) => {
  if (!Array.isArray(items) || !items.length) return null;
  const lines = (items as unknown[]).map((item) => {
    if (!isRecord(item)) return null;
    const quantity = numeric(item.quantity ?? item.qty);
    const unitPrice = numeric(item.unitPrice ?? item.price ?? item.rate);
    const discount = numeric(item.discountPercent ?? 0);
    if (!quantity || !unitPrice || !discount || quantity.lt(0) || unitPrice.lt(0) || discount.lt(0) || discount.gt(100)) return null;
    return { quantity: quantity.toNumber(), unitPrice: unitPrice.toNumber(), discountPercent: discount.toNumber() };
  });
  return lines.every((line) => line !== null) ? lines : null;
};

const satang = (value: number) => money(new Prisma.Decimal(value).div(100));

/** Printed on every quotation, before the notes typed on the quotation itself. */
const quotationNotes = [
  "ราคาค่าเช่ารวมภาษีมูลค่าเพิ่มแล้ว",
  "มัดจำประกันสินค้าได้รับคืนเมื่อคืนสินค้าครบและอยู่ในสภาพเดิม",
  "คืนสินค้าเกินกำหนดมีค่าปรับรายวันตามเงื่อนไขการเช่า",
  "โปรดตรวจสอบบัญชีธนาคารของบริษัทก่อนชำระเงิน",
];

export const quotationDocument = (
  company: CompanyProfile | null,
  quotation: Prisma.QuotationGetPayload<{ include: { customer: true } }> & { project: ProjectRef | null },
): RentalQuotationDocument => {
  const terms = {
    discount: quotation.discount.toNumber(), shippingFee: quotation.shippingFee.toNumber(), depositPercent: quotation.depositPercent,
  };
  const lines = pricedLines(quotation.items);
  const priced = lines && quotationAmounts(lines, terms);
  // Quotations saved without priced lines only have a total; never print a sum that disagrees with it.
  const itemised = priced && new Prisma.Decimal(priced.withVat).div(100).equals(quotation.total);
  const amounts = itemised ? priced : quotationAmounts(
    [{ quantity: 1, unitPrice: quotation.total.toNumber() }], { discount: 0, shippingFee: 0, depositPercent: terms.depositPercent });
  const items = lineItems(quotation.items);
  const own = noteBlocks(quotation.notes);
  return {
    ...base(company, quotation.customer), ...net(new Prisma.Decimal(amounts.net).div(100)),
    title: "ใบเสนอราคา", number: quotation.number, issuedAt: shortDate(quotation.createdAt),
    validity: quotation.validUntil ? {
      days: Math.max(0, Math.ceil((quotation.validUntil.getTime() - quotation.createdAt.getTime()) / DAY)),
      expiresAt: shortDate(quotation.validUntil),
    } : null,
    signs: ["ผู้สั่งเช่าสินค้า", "ผู้อนุมัติใบเสนอราคา"], orderNumber: quotation.project?.code ?? null, period: range(quotation.project),
    shippingMethod: dash(quotation.shippingMethod),
    items: items.length ? items.map((item, index) => ({
      ...item, discount: lines?.[index]?.discountPercent ? `${lines[index].discountPercent}%` : "",
      total: itemised ? satang(amounts.lines[index]) : item.total,
    })) : [{ name: quotation.title, variant: "", detail: "", quantity: 1, unitPrice: money(quotation.total), discount: "", total: money(quotation.total) }],
    summary: [
      { label: "รวมเป็นเงิน", value: satang(amounts.regular) },
      { label: "ส่วนลด", value: satang(amounts.price - amounts.regular) },
      { label: "ส่วนลดเพิ่มเติม", value: amounts.extraDiscount ? satang(-amounts.extraDiscount) : "-" },
      { label: "ค่าจัดส่ง", value: amounts.shipping ? satang(amounts.shipping) : "ฟรี" },
      { label: "ยอดรวมหลังหักส่วนลด", value: satang(amounts.withVat) },
      { label: `ภาษีมูลค่าเพิ่ม ${VAT_PERCENT}%`, value: satang(amounts.vat) },
      { label: "ราคาไม่รวมภาษีมูลค่าเพิ่ม", value: satang(amounts.beforeVat) },
      { label: `มัดจำประกันสินค้า ${terms.depositPercent}%`, note: "(ได้คืนเมื่อคืนสินค้า)", value: satang(amounts.deposit) },
    ],
    notes: [...quotationNotes, ...own.notes], terms: own.terms,
  };
};

export const contractDocument = (
  company: CompanyProfile | null,
  contract: Prisma.ContractGetPayload<{ include: { project: { include: { customer: true } } } }>,
): RentalQuotationDocument => ({
  ...base(company, contract.project.customer), ...net(contract.total),
  title: "สัญญาเช่าอุปกรณ์", number: contract.number, issuedAt: shortDate(contract.createdAt),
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
  title: "ใบแจ้งหนี้", number: invoice.number, issuedAt: shortDate(invoice.issueDate),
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
  title: "ใบเสร็จรับเงิน", number: `RC-${invoice.number}-${sequence}`, issuedAt: shortDate(payment.paidAt),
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
  title: "ใบเช็คสินค้า", number: `CL-${project.code}`, issuedAt: shortDate(new Date()),
  signs: ["ผู้จัดเตรียม", "ผู้ตรวจสอบ"], orderNumber: project.code, period: range(project),
  items: project.reservations.flatMap(({ equipment, units, qty }) => {
    const row = { name: equipment.name, variant: "", unitPrice: "", discount: "", total: "" };
    const bulk = qty - units.length;
    return [
      ...units.map(({ unit }) => ({ ...row, detail: unitCode(unit), quantity: 1 })),
      ...(bulk > 0 ? [{ ...row, detail: equipment.sku, quantity: bulk }] : []),
    ];
  }),
  checks: ["เตรียมแล้ว", "ส่งมอบ", "รับคืน"],
});
