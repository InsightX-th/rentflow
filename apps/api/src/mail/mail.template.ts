import { escapeHtml as e } from "../documents/rental-quotation.html";
import type { Alert } from "../operations/alerts.service";

const colours = { error: "#c92a2a", warning: "#b88600", success: "#007a3f" };
const when = new Intl.DateTimeFormat("th-TH", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Bangkok" });

export interface MailContent { brand: string; siteUrl: string; heading: string; intro: string; alerts: Pick<Alert, "tone" | "title" | "detail" | "at" | "to">[] }

/** Tables and inline styles: mail clients ignore almost everything newer. */
export const alertMail = ({ brand, siteUrl, heading, intro, alerts }: MailContent) => {
  const link = (path: string) => siteUrl + path;
  const rows = alerts.map(({ tone, title, detail, at, to }) => `<tr><td style="padding:14px 0;border-bottom:1px solid #dde4f6">
      <a href="${e(link(to))}" style="color:#0b1437;text-decoration:none;font-size:16px;font-weight:bold"><span style="color:${colours[tone]}">●</span> ${e(title)}</a>
      <div style="padding-top:3px;font-size:15px;color:#37415f">${e(detail)}</div><div style="padding-top:2px;font-size:13px;color:#5f6a8a">${e(when.format(at))}</div>
    </td></tr>`).join("");
  return {
    html: `<!DOCTYPE html><html lang="th"><body style="margin:0;padding:24px 12px;background:#eaeefa;font-family:'Noto Sans Thai',Tahoma,Arial,sans-serif;line-height:1.6">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:14px">
    <tr><td style="padding:20px 24px;background:#004dff;border-radius:14px 14px 0 0;color:#ffffff;font-size:18px;font-weight:bold">${e(brand)}</td></tr>
    <tr><td style="padding:24px">
      <div style="font-size:20px;font-weight:bold;color:#0b1437">${e(heading)}</div><div style="padding:4px 0 8px;font-size:15px;color:#5f6a8a">${e(intro)}</div>
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0">${rows}</table>
      <div style="padding-top:22px"><a href="${e(link("/dashboard"))}" style="display:inline-block;padding:11px 22px;background:#004dff;border-radius:10px;color:#ffffff;font-size:15px;font-weight:bold;text-decoration:none">เปิดระบบ</a></div>
    </td></tr>
    <tr><td style="padding:14px 24px;border-top:1px solid #dde4f6;font-size:13px;color:#5f6a8a">ปิดหรือเปลี่ยนอีเมลนี้ได้ที่เมนูชื่อผู้ใช้ &gt; แจ้งเตือนทางอีเมล</td></tr>
  </table>
</td></tr></table></body></html>`,
    text: [heading, intro, "", ...alerts.flatMap(({ title, detail, to }) => [`• ${title}: ${detail}`, `  ${link(to)}`]), "", "ปิดอีเมลนี้ได้ที่เมนูชื่อผู้ใช้ > แจ้งเตือนทางอีเมล"].join("\n"),
  };
};
