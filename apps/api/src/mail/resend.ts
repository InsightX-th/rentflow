import { createHash } from "node:crypto";

/** Overridden by tests only. */
const API = process.env.RESEND_API_URL ?? "https://api.resend.com";

export interface Sender { apiKey: string; senderName: string; senderEmail: string }
export interface Message { to: string; subject: string; html: string; text: string }
/** `stop`: the next message would fail the same way. */
export type SendResult = { ok: true } | { ok: false; reason: string; stop: boolean };

const explain = (status: number, name: string, message: string): string => {
  if (status === 401 || name === "invalid_api_key") return "Resend ไม่รับคีย์ API นี้ ตรวจคีย์อีกครั้ง";
  if (/testing emails/i.test(message)) return "ยังไม่ได้ยืนยันโดเมนใน Resend จึงส่งได้เฉพาะอีเมลเจ้าของบัญชี Resend";
  if (/domain/i.test(message) && /verif/i.test(message)) return "โดเมนของอีเมลผู้ส่งยังไม่ได้ยืนยันใน Resend";
  if (/quota/i.test(name)) return "ใช้โควตาส่งของ Resend ครบแล้ว";
  if (status === 429) return "ส่งถี่เกินไป ระบบจะลองใหม่เอง";
  return status >= 500 ? "Resend ขัดข้องชั่วคราว ระบบจะลองใหม่เอง" : `Resend ไม่รับอีเมลนี้ (${status}${name ? ` ${name}` : ""})`;
};

export const sendMail = async ({ apiKey, senderName, senderEmail }: Sender, { to, subject, html, text }: Message): Promise<SendResult> => {
  const body = JSON.stringify({ from: senderName ? `"${senderName}" <${senderEmail}>` : senderEmail, to: [to], subject, html, text });
  try {
    const response = await fetch(`${API}/emails`, {
      method: "POST", body, signal: AbortSignal.timeout(15_000),
      headers: {
        authorization: `Bearer ${apiKey}`, "content-type": "application/json", "user-agent": "rentflow/1.0",
        // If the answer is lost on the way back, sending the same mail again does not deliver it twice.
        "idempotency-key": createHash("sha256").update(body).digest("hex"),
      },
    });
    if (response.ok) return { ok: true };
    const problem = await response.json().catch(() => null) as { name?: unknown; message?: unknown } | null;
    return { ok: false, reason: explain(response.status, String(problem?.name ?? ""), String(problem?.message ?? "")), stop: [401, 429].includes(response.status) || response.status >= 500 };
  } catch {
    return { ok: false, reason: "ติดต่อ Resend ไม่ได้ ตรวจอินเทอร์เน็ตของเครื่องที่รัน API", stop: true };
  }
};
