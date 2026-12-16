import type { CompanyProfile } from "@prisma/client";
import type { ReportInfo } from "@rentflow/shared";
import type { Cell, Format, Range, Report } from "../reports/reports.service";
import { letterhead } from "./document-data";
import { documentHead, documentPage, documentSigns, escapeHtml as e } from "./rental-quotation.html";

export interface ReportDocument extends Report, ReturnType<typeof letterhead> {
  title: string;
  period: string;
  issuedAt: string;
  issuedBy: string;
  note: string;
}

const number = new Intl.NumberFormat("th-TH", { maximumFractionDigits: 2 });
const money = new Intl.NumberFormat("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const day = new Intl.DateTimeFormat("th-TH", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Bangkok" });
const show = (value: Cell, format: Format): string => {
  if (value === null || value === "") return "-";
  if (format === "money") return money.format(Number(value));
  if (format === "number") return number.format(Number(value));
  if (format === "percent") return `${number.format(Number(value))}%`;
  if (format === "days") return `${number.format(Number(value))} วัน`;
  return format === "date" ? day.format(new Date(value)) : String(value);
};

export const reportDocument = (
  company: CompanyProfile | null, report: Report, info: ReportInfo, range: Range, issuedBy: string,
): ReportDocument => ({
  ...letterhead(company), ...report, title: `รายงาน${info.label}`, issuedBy, issuedAt: day.format(new Date()),
  period: info.snapshot ? `ณ ${day.format(new Date())}` : `${day.format(range.gte)} - ${day.format(range.lte)}`, note: info.note ?? "",
});

/** More bars than this would push the table off the first sheet. */
const MAX_BARS = 14;
const CSS = `  .items { font-size: 10.5px; }
  .items th { text-align: right; }
  .items th.l, .items td.l { text-align: left; }
  .items tr.total td { font-weight: 700; border-top: 1.5px solid #004dff; border-bottom: 1.5px solid #004dff; }
  .kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-top: 18px; }
  .kpi { padding: 9px 12px; border: 1px solid #d6e2ff; border-left: 3px solid #004dff; border-radius: 4px; }
  .kpi b { display: block; font-size: 15px; line-height: 1.4; }
  .chart { margin-top: 16px; }
  .legend { display: flex; gap: 18px; margin-bottom: 6px; }
  .legend i { display: inline-block; width: 9px; height: 9px; margin-right: 5px; border-radius: 2px; }
  .bar { display: grid; grid-template-columns: 30% 1fr 24mm; gap: 10px; align-items: center; padding: 1.5px 0; }
  .bar span:first-child { overflow: hidden; white-space: nowrap; text-overflow: ellipsis; line-height: 1.8; }
  .bar i { display: block; height: 9px; border-radius: 0 2px 2px 0; }
`;
/** Nine columns do not fit across an upright sheet. */
const LANDSCAPE = `  @page { size: A4 landscape; }
  .page { width: calc(297mm - 28mm); height: calc(210mm - 28mm - 2px); }
`;
const colours = ["#004dff", "#00ab58"];

const chart = ({ format, series, points }: Report["chart"]) => {
  if (points.length > MAX_BARS || !points.some(({ values }) => values.some(Boolean))) return "";
  const top = Math.max(...points.flatMap(({ values }) => values.map(Math.abs)));
  const legend = series.map((name, index) => `<span><i style="background:${colours[index]}"></i>${e(name)}</span>`).join("");
  const bars = points.flatMap(({ label, values }) => values.map((value, index) =>
    `<div class="bar"><span>${index ? "" : e(label)}</span><span><i style="width:${Math.abs(value) / top * 100}%;background:${value < 0 ? "#b32424" : colours[index]}"></i></span><span class="r">${e(show(value, format))}</span></div>`)).join("");
  return `<div class="chart"><div class="legend">${legend}</div>${bars}</div>`;
};

export const reportHtml = (doc: ReportDocument, fontFace = ""): string => {
  const wide = doc.columns.length > 7;
  const left = ({ format }: { format: Format }) => format === "text" || format === "date";
  // Names need the room; figures share what is left evenly.
  const weight = (column: Report["columns"][number], index: number) => index === 0 ? 2.4 : column.format === "text" ? 1.5 : 1;
  const all = doc.columns.reduce((sum, column, index) => sum + weight(column, index), 0);
  const cell = (column: Report["columns"][number], text: string) => `<td class="${left(column) ? "l" : "r"}">${e(text)}</td>`;
  const summed = (format: Format) => format === "money" || format === "number";
  const rows = doc.rows.map((row) => `<tr>${doc.columns.map((column) => cell(column, show(row[column.key] ?? null, column.format))).join("")}</tr>`);
  const total = doc.rows.length > 1 && doc.columns.some(({ format }) => summed(format))
    ? `<tr class="total">${doc.columns.map((column, index) => cell(column, index === 0 ? "รวม"
      : summed(column.format) ? show(doc.rows.reduce((sum, row) => sum + Number(row[column.key] ?? 0), 0), column.format) : "")).join("")}</tr>` : "";
  return documentPage({
    title: `${doc.title} ${doc.period}`, fontFace, css: CSS + (wide ? LANDSCAPE : ""),
    header: documentHead(doc, `        <tr><td>ช่วงข้อมูล</td><td>${e(doc.period)}</td></tr>
        <tr><td>วันที่ออกรายงาน</td><td>${e(doc.issuedAt)}</td></tr>
        <tr><td>ผู้ออกรายงาน</td><td>${e(doc.issuedBy)}</td></tr>
        <tr><td>จำนวนรายการ</td><td>${number.format(doc.rows.length)}</td></tr>`),
    intro: `<div class="kpis">${doc.kpis.map(({ label, value, format }) => `<div class="kpi"><span class="muted">${e(label)}</span><b>${e(show(value, format))}</b></div>`).join("")}</div>${chart(doc.chart)}`,
    table: `<table class="items"><thead><tr>${doc.columns.map((column, index) =>
      `<th class="${left(column) ? "l" : ""}" style="width:${weight(column, index) / all * 100}%">${e(column.label)}</th>`).join("")}</tr></thead><tbody></tbody></table>`,
    rows: rows.length ? rows.join("") + total : `<tr><td class="c" colspan="${doc.columns.length}">ไม่มีข้อมูลในช่วงนี้</td></tr>`,
    footer: `<div class="footer">${doc.note ? `<div><b>หมายเหตุ</b><p>${e(doc.note)}</p></div>` : ""}
  ${documentSigns(["ผู้จัดทำรายงาน", "ผู้ตรวจสอบ"])}
  </div>`,
  });
};
