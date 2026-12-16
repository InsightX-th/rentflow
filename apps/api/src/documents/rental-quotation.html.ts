export const escapeHtml = (value: unknown): string => String(value ?? "")
  .replaceAll("&", "&amp;")
  .replaceAll("<", "&lt;")
  .replaceAll(">", "&gt;")
  .replaceAll('"', "&quot;")
  .replaceAll("'", "&#39;");

export interface RentalQuotationDocument {
  company: { name: string; address: string; phone: string; taxId: string; website: string };
  /** Validated PNG/JPEG data URI, or null when no logo is configured. */
  logo: string | null;
  title: string;
  number: string;
  issuedAt: string;
  validity: { days: number; expiresAt: string } | null;
  signs: [string, string];
  orderNumber: string | null;
  period: string;
  shippingMethod: string;
  customer: {
    name: string;
    billingName: string | null;
    address: string;
    phone: string;
    email: string;
    taxId: string | null;
  };
  items: {
    name: string;
    variant: string;
    detail: string;
    quantity: number | string;
    unitPrice: string;
    discount: string;
    total: string;
  }[];
  summary: { label: string; value: string; note?: string }[];
  netAmount: string;
  netText: string;
  /** Bank logos are validated PNG/JPEG data URIs, or null. */
  banks: { name: string; account: string; logo: string | null }[];
  payment: { method: string; reference: string | null } | null;
  notes: string[];
  /** Long text (contract terms, long notes) that flows across pages after the items. */
  terms: { title: string; paragraphs: string[] } | null;
  checks: string[] | null;
}

const e = escapeHtml;

const PAGINATE = `globalThis.paginate = () => {
  if (document.querySelector('.page')) return;
  const part = (id) => document.getElementById(id).content;
  const fits = (page) => page.scrollHeight <= page.clientHeight;
  const newPage = () => {
    const page = document.createElement('div');
    page.className = 'page';
    page.append(part('q-header').cloneNode(true));
    document.body.append(page);
    return page;
  };
  const newTable = (page) => {
    page.append(part('q-table').cloneNode(true));
    return page.querySelector('.items tbody');
  };
  let page = newPage();
  // Only the first sheet carries the summary of a report.
  page.append(part('q-intro').cloneNode(true));
  let body = null;
  for (const row of [...part('q-rows').querySelectorAll('tr')]) {
    body ??= newTable(page);
    body.append(row);
    if (!fits(page) && body.children.length > 1) {
      page = newPage();
      body = newTable(page);
      body.append(row);
    }
  }
  for (const term of [...part('q-terms').children]) {
    page.append(term);
    if (!fits(page)) {
      page = newPage();
      page.append(term);
    }
  }
  const footer = part('q-footer').firstElementChild.cloneNode(true);
  page.append(footer);
  if (!fits(page)) newPage().append(footer);
  const pages = document.querySelectorAll('.page');
  if (pages.length > 1) {
    pages.forEach((item, index) => {
      const no = document.createElement('div');
      no.className = 'page-no';
      no.textContent = 'หน้า ' + (index + 1) + ' / ' + pages.length;
      item.append(no);
    });
  }
};`;

const CHECKLIST_CSS = `  .box { display: inline-block; width: 14px; height: 14px; border: 1.5px solid #3d3d3d; border-radius: 2px; vertical-align: middle; }
  .remark { height: 64px; margin-top: 4px; border: 1px solid #d6e2ff; }
`;

/** Splits text into blocks far smaller than a page, so pagination never has to clip one. */
export const toParagraphs = (text: string, size = 500): string[] =>
  text.split(/\r?\n/).filter((line) => line.trim()).flatMap((line) => {
    const chars = [...line];
    const blocks: string[] = [];
    while (chars.length > size) {
      const space = chars.lastIndexOf(" ", size);
      blocks.push(chars.splice(0, space > size / 2 ? space + 1 : size).join(""));
    }
    return [...blocks, chars.join("")];
  });

/** The sheet every document is printed on. Each part is already escaped HTML; paginate() lays them out. */
export const documentPage = ({ title, header, intro = "", table, rows, terms = "", footer, css = "", fontFace = "" }: {
  title: string; header: string; intro?: string; table: string; rows: string; terms?: string; footer: string; css?: string; fontFace?: string;
}): string => `<!DOCTYPE html>
<html lang="th">
<head>
<meta charset="utf-8">
<title>${e(title)}</title>
<!-- Google Sans (มีชุดอักษรไทย) จาก Google Fonts — โหลดไม่ได้จะใช้ Noto Sans Thai ที่ฝังมากับ API แทน -->
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Google+Sans:wght@400;500;600;700&display=block">
<style>
  ${fontFace}
  /* ขอบกระดาษ 14mm — .page สูงเต็มพื้นที่พิมพ์ ให้ส่วนสรุปยอด/ลงชื่อ (margin-top: auto) ชิดล่างหน้ากระดาษ */
  @page { size: A4; margin: 14mm; }
  * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  body { margin: 0; font-family: 'Google Sans', 'Noto Sans Thai', sans-serif; font-size: 11px; line-height: 1.5; color: #1a1a1a; }
  p { margin: 0; }
  table { border-collapse: collapse; }
  b, th { font-weight: 600; }
  /* หนึ่ง .page = กระดาษ A4 หนึ่งแผ่น (พื้นที่พิมพ์หลังหักขอบ) */
  /* กว้าง/สูงเท่าพื้นที่พิมพ์ A4 ตายตัว — paginate() วัดตอนยังเป็นโหมดจอ ความสูงแถวต้องเท่าตอนพิมพ์
     padding-bottom เว้นที่ให้ "หน้า x / y" ไม่ทับแถวสุดท้าย */
  .page { width: calc(210mm - 28mm); height: calc(297mm - 28mm - 2px); padding-bottom: 16px; overflow: hidden; display: flex; flex-direction: column; position: relative; break-after: page; }
  .page > * { flex-shrink: 0; }
  .page:last-child { break-after: auto; }
  .page-no { position: absolute; right: 0; bottom: 0; font-size: 10px; color: #6b6b6b; }
  .muted { color: #6b6b6b; }
  .c { text-align: center; }
  .r { text-align: right; }
  .head { display: flex; justify-content: space-between; gap: 32px; }
  .company { flex: 1; display: flex; flex-direction: column; gap: 12px; }
  .company img { height: 32px; width: auto; align-self: flex-start; }
  .company h2 { margin: 0 0 2px; font-size: 15px; font-weight: 700; }
  .company .info { display: flex; flex-direction: column; gap: 1px; color: #3d3d3d; }
  .doc { display: flex; flex-direction: column; align-items: flex-end; gap: 8px; }
  .doc h1 { margin: 0; font-size: 26px; line-height: 1.2; font-weight: 700; color: #004dff; }
  .doc td { padding: 1px 0 1px 20px; white-space: nowrap; }
  .doc td:first-child { font-weight: 600; padding-left: 0; }
  .doc tr.sep td { border-top: 1px solid #d9d9d9; padding-top: 5px; }
  .customer { display: grid; grid-template-columns: 1.4fr 1fr; gap: 32px; margin-top: 18px; padding: 10px 0; border-top: 1px solid #d9d9d9; border-bottom: 1px solid #d9d9d9; }
  .customer td { padding: 1px 0; vertical-align: top; }
  .customer td:first-child { font-weight: 600; padding-right: 20px; white-space: nowrap; }
  /* ความกว้างคอลัมน์ตายตัว (ตาม th) — คำอธิบายบรรทัดเดียวจะได้ตัด … แทนดันตารางให้กว้างเกินกระดาษ */
  .items { width: 100%; margin-top: 18px; table-layout: fixed; }
  /* สี primary ของเว็บ (#004dff) แบบอ่อน */
  .items th { background: #e5edff; padding: 7px 8px; text-align: center; font-size: 11px; }
  .items td { padding: 7px 8px; border-bottom: 1px solid #d6e2ff; vertical-align: top; overflow-wrap: anywhere; }
  .items .name { font-weight: 500; }
  .items .variant { font-size: 10.5px; color: #3d3d3d; }
  /* คำอธิบายบรรทัดเดียว ยาวเกินตัดเป็น … (line-height สูงพอไม่ให้สระบน/ล่างถูกตัด) */
  .detail {
    margin-top: 1px;
    font-size: 10px;
    line-height: 1.8;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .term { margin-top: 4px; overflow-wrap: anywhere; }
  .term-title { margin-top: 16px; font-size: 12px; }
  .footer { margin-top: auto; padding-top: 12px; display: flex; flex-direction: column; gap: 16px; break-inside: avoid; }
  .bottom { display: flex; justify-content: space-between; gap: 32px; }
  .left { flex: 1; display: flex; flex-direction: column; gap: 12px; }
  .left ul { margin: 4px 0 0; padding-left: 16px; display: flex; flex-direction: column; gap: 1px; }
  .banks { display: flex; flex-wrap: wrap; gap: 6px 28px; margin-top: 6px; }
  .bank { display: flex; gap: 10px; align-items: flex-start; }
  .bank img { width: 26px; height: 26px; object-fit: contain; }
  .totals { width: 46%; }
  .totals table { width: 100%; }
  .totals th { text-align: right; padding: 2px 20px 2px 0; }
  .totals td { text-align: right; padding: 2px 0; white-space: nowrap; vertical-align: top; }
  .totals .note { font-weight: 400; font-size: 10px; }
  .totals tr.net th, .totals tr.net td { border-top: 1.5px solid #004dff; border-bottom: 1.5px solid #004dff; padding-top: 6px; padding-bottom: 6px; vertical-align: middle; }
  .totals tr.net th { font-size: 12.5px; }
  .totals tr.net td { font-size: 20px; font-weight: 700; color: #004dff; }
  .totals .text { text-align: right; margin-top: 6px; color: #3d3d3d; }
  .signs { display: flex; justify-content: center; gap: 140px; }
  .sign { width: 180px; text-align: center; display: flex; flex-direction: column; gap: 6px; }
  .sign .line { height: 26px; border-bottom: 1px dashed #9a9a9a; }
${css}</style>
</head>
<body>
<template id="q-header">${header}</template>
<template id="q-intro">${intro}</template>
<template id="q-table">${table}</template>
<template id="q-rows"><table><tbody>${rows}</tbody></table></template>
<template id="q-terms">${terms}</template>
<template id="q-footer">${footer}</template>
<script>${PAGINATE}</script>
</body>
</html>`;

/** Company on the left, title and document details on the right. Every document starts with it. */
export const documentHead = (
  { company, logo, title }: Pick<RentalQuotationDocument, "company" | "logo" | "title">, details: string,
) => `  <div class="head">
    <div class="company">
      ${logo ? `<img src="${e(logo)}" alt="${e(company.name)}">` : ""}
      <div>
        <h2>${e(company.name)}</h2>
        <div class="info">
          <p>${e(company.address)}</p>
          <p><b>โทร</b> ${e(company.phone)} &nbsp;·&nbsp; <b>เว็บไซต์</b> ${e(company.website)}</p>
          <p><b>เลขประจำตัวผู้เสียภาษี</b> ${e(company.taxId)}</p>
        </div>
      </div>
    </div>
    <div class="doc">
      <h1>${e(title)}</h1>
      <table>
${details}
      </table>
    </div>
  </div>`;

export const documentSigns = (signs: readonly string[]) => `<div class="signs">
${signs.map((sign) => `    <div class="sign"><div class="line"></div><b>${e(sign)}</b><div>วันที่ ....................</div></div>`).join("\n")}
  </div>`;

export const rentalQuotationHtml = (doc: RentalQuotationDocument, fontFace = ""): string => {
  const itemRows = doc.items
    .map(
      (item, index) => `<tr>
        <td class="c">${index + 1}</td>
        <td><div class="name">${e(item.name)}</div>${item.variant ? `<div class="variant">สภาพสินค้า: ${e(item.variant)}</div>` : ""}${item.detail ? `<div class="muted detail">${e(item.detail)}</div>` : ""}</td>
        <td class="c">${e(item.quantity)}</td>
        ${
          doc.checks
            ? `${doc.checks.map(() => '<td class="c"><span class="box"></span></td>').join("")}<td></td>`
            : `<td class="r">${e(item.unitPrice)}</td>
        <td class="c">${e(item.discount)}</td>
        <td class="r">${e(item.total)}</td>`
        }
      </tr>`,
    )
    .join("");
  const summaryRows = doc.summary
    .map(
      (row) =>
        `<tr><th>${e(row.label)}${row.note ? `<div class="muted note">${e(row.note)}</div>` : ""}</th><td>${e(row.value)}</td></tr>`,
    )
    .join("");
  const banks = doc.banks
    .map(
      (bank) => `<div class="bank">${bank.logo ? `<img src="${e(bank.logo)}" alt="">` : ""}<div>
        <b>${e(bank.name)}</b><div>${e(bank.account)}</div><div class="muted">${e(doc.company.name)}</div>
      </div></div>`,
    )
    .join("");
  const customer = doc.customer;
  const header = `${documentHead(doc, `        <tr><td>เลขที่เอกสาร</td><td>${e(doc.number)}</td></tr>
        <tr><td>วันที่เอกสาร</td><td>${e(doc.issuedAt)}</td></tr>
        ${doc.orderNumber ? `<tr><td>อ้างอิงคำสั่งเช่า</td><td>#${e(doc.orderNumber)}</td></tr>` : ""}
        <tr><td>ช่วงเวลาเช่า</td><td>${e(doc.period)}</td></tr>
        <tr><td>การจัดส่ง</td><td>${e(doc.shippingMethod)}</td></tr>
        ${doc.validity ? `<tr class="sep"><td>ยืนราคาภายใน</td><td>${doc.validity.days} วัน</td></tr><tr><td>วันที่หมดอายุ</td><td>${e(doc.validity.expiresAt)}</td></tr>` : ""}`)}

  <div class="customer">
    <table>
      <tr><td>ลูกค้า</td><td>${e(customer.name)}</td></tr>
      ${customer.billingName ? `<tr><td>ออกในนาม</td><td>${e(customer.billingName)}</td></tr>` : ""}
      <tr><td>ที่อยู่</td><td>${e(customer.address)}</td></tr>
    </table>
    <table>
      <tr><td>เบอร์โทรศัพท์</td><td>${e(customer.phone)}</td></tr>
      <tr><td>อีเมล</td><td>${e(customer.email)}</td></tr>
      ${customer.taxId === null ? "" : `<tr><td>เลขประจำตัวผู้เสียภาษี</td><td>${e(customer.taxId || "-")}</td></tr>`}
    </table>
  </div>

`;
  const table = `  <table class="items">
    <thead>
      <tr>
        <th style="width: 6%">ลำดับ</th>
        <th style="width: ${doc.checks ? 42 : 44}%; text-align: left">รายการ</th>
        <th style="width: 8%">จำนวน</th>
        ${
          doc.checks
            ? `${doc.checks.map((check) => `<th style="width: 10%">${e(check)}</th>`).join("")}
        <th style="width: 14%; text-align: left">หมายเหตุ</th>`
            : `<th style="width: 15%; text-align: right">ราคา / หน่วย</th>
        <th style="width: 10%">ส่วนลด</th>
        <th style="width: 17%; text-align: right">มูลค่ารวม</th>`
        }
      </tr>
    </thead>
    <tbody></tbody>
  </table>

`;
  const terms = doc.terms
    ? `<p class="term term-title"><b>${e(doc.terms.title)}</b></p>${doc.terms.paragraphs.map((line) => `<p class="term">${e(line)}</p>`).join("")}`
    : "";
  const bottom = doc.checks
    ? `<div><b>หมายเหตุเพิ่มเติม</b><div class="remark"></div></div>`
    : `<div class="bottom">
    <div class="left">
      ${doc.notes.length ? `<div><b>หมายเหตุ</b><ul>${doc.notes.map((note) => `<li>${e(note)}</li>`).join("")}</ul></div>` : ""}
      ${
        doc.payment
          ? `<div><b>การชำระเงิน</b><p>ชำระแล้วผ่าน ${e(doc.payment.method)}</p>${doc.payment.reference ? `<p>เลขอ้างอิง ${e(doc.payment.reference)}</p>` : ""}</div>`
          : banks
            ? `<div><b>ชำระเงิน (โอนเงินเข้าบัญชีในนามบริษัทเท่านั้น)</b><div class="banks">${banks}</div></div>`
            : ""
      }
    </div>
    <div class="totals">
      <table>
        ${summaryRows}
        <tr class="net"><th>ยอดสุทธิ</th><td>${e(doc.netAmount)}</td></tr>
      </table>
      <p class="text">( ${e(doc.netText)} )</p>
    </div>
  </div>`;
  const footer = `  <div class="footer">
  ${bottom}

  ${documentSigns(doc.signs)}
  </div>
`;
  return documentPage({
    title: `${doc.title} ${doc.number}`, header, table, rows: itemRows, terms, footer, css: doc.checks ? CHECKLIST_CSS : "", fontFace,
  });
};
