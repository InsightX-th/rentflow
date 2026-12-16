# การทดสอบ RentFlow

[กลับไป README](../README.md) · [Environment](environment.md)

## เลือกชุดทดสอบ

| งาน | คำสั่งจาก root | สิ่งที่ต้องมี |
| --- | --- | --- |
| ตรวจโค้ด | `pnpm lint` และ `pnpm typecheck` | dependencies และ Prisma Client ที่ตรงกับ schema |
| Unit ทุก workspace | `pnpm test` | build Shared ก่อนบนเครื่องใหม่ |
| ฟังก์ชันฝั่งเว็บ | `pnpm --filter @rentflow/web test` | ตัวอย่างวันที่ จำนวนเงิน และข้อมูลสแกน |
| สูตรคำนวณกลาง | `pnpm --filter @rentflow/shared test` | Vitest ใน workspace |
| Integration | `pnpm --filter @rentflow/api test:integration` | build ล่าสุด ฐานทดสอบ และ Chrome สำหรับ PDF |
| E2E | `pnpm --filter @rentflow/api test:e2e` | build ล่าสุด ฐานทดสอบ และ Chrome |
| ก่อนรวมงานหรือปล่อยรุ่น | `pnpm test:full` | สภาพแวดล้อมทดสอบแยก พร้อมเครื่องมือครบทุกชุด |

`pnpm test` รันเฉพาะ unit ของ API ร่วมกับชุดของ Web และ Shared ส่วน `pnpm test:full` สร้าง Prisma Client, ตรวจ lint และ typecheck, เริ่มฐานในเครื่องถ้ามี, build แล้วรัน unit, integration และ E2E ตามลำดับ

## เตรียมฐานทดสอบ

> **ข้อมูลจะถูกลบ** [global-setup.ts](../apps/api/test/global-setup.ts) ลบฐาน `rentflow_workflow_test` แบบบังคับ สร้างใหม่ แล้วลง migration ก่อนชุด integration และ E2E ห้ามแชร์ฐานนี้ระหว่างงานที่รันพร้อมกัน

1. ใช้คลัสเตอร์ PostgreSQL สำหรับทดสอบบน `127.0.0.1` หรือ `localhost` บัญชีทดสอบต้องเชื่อมต่อฐาน `postgres` และสร้างหรือลบฐานทดสอบได้
2. กำหนด `TEST_DATABASE_URL` อย่างชัดเจน หากเว้นไว้ [Vitest config](../apps/api/vitest.config.mts) จะสร้าง URL จาก `DATABASE_URL` โดยเปลี่ยนชื่อฐานและคงเซิร์ฟเวอร์เดิม
3. ตรวจว่าพอร์ตเป็นของคลัสเตอร์ทดสอบและใช้ข้อมูลจำลองเท่านั้น [Harness](../apps/api/test/harness.ts) สร้างบัญชีจำลองตามบทบาทและเปิดเว็บกับ API บนพอร์ตชั่วคราว

```bash
export TEST_DATABASE_URL=postgresql://TEST_USER:TEST_PASSWORD@127.0.0.1:5432/rentflow_workflow_test
pnpm test:full
```

แทนค่าตัวอย่างด้วยบัญชีทดสอบผ่าน environment ที่ปลอดภัย ถ้าจะรันเฉพาะ integration หรือ E2E ให้รัน `pnpm db:generate` และ `pnpm build` หลังเปลี่ยนซอร์ส เพราะชุดทดสอบเปิดไฟล์ที่ build แล้ว

## กรณีที่ควรทดสอบตามงาน

| เปลี่ยนส่วนไหน | ผลที่ควรรักษา | ชุดเริ่มต้น |
| --- | --- | --- |
| เข้าสู่ระบบและปรับสิทธิ์ | หลังถอนสิทธิ์ เซสชันเดิมอ่านข้อมูลที่ถูกจำกัดจาก API การค้นหา แดชบอร์ด และแจ้งเตือนไม่ได้ | [auth](../apps/api/test/auth.integration.test.ts), [Turnstile](../apps/api/test/turnstile.unit.test.ts) |
| คลังและจอง | การจองพร้อมกันไม่เกินจำนวน สแกนคืนซ้ำไม่เพิ่มของ | [workflow](../apps/api/test/workflow.integration.test.ts), [scan](../apps/web/test/scan-session.test.ts) |
| วันที่และรับเงิน | วันธุรกิจไทยถูกต้อง ปิดยอด 10 สตางค์ได้ ส่งซ้ำด้วยรหัสเดิมมีงวดเดียว | [balance](../apps/api/test/balance.unit.test.ts), [payment](../apps/web/test/payment.test.ts) |
| การแจ้งเตือนและ AI | เลือกผู้รับและข้อมูลตามสิทธิ์ เก็บคีย์โดยไม่ส่งกลับให้เว็บ | [mail](../apps/api/test/mail.integration.test.ts), [lifecycle](../apps/api/test/lifecycle.integration.test.ts) |
| ย้ายกุญแจ | ข้อมูลเดิมใช้ได้หลังย้าย รันซ้ำได้ และกุญแจเก่าเปิดข้อมูลที่หมุนแล้วไม่ได้ | [credentials](../apps/api/test/credentials.integration.test.ts) |
| หน้าจอและเอกสาร | ทำรายการผ่านเบราว์เซอร์ได้ทั้งจอเล็กและใหญ่ ตรวจ PDF และ CSV | [UI](../apps/api/test/ui.e2e.test.ts), [documents](../apps/api/test/documents.unit.test.ts) |

บางกรณี E2E ใช้ข้อมูลจากกรณีก่อนหน้า ควรรันทั้งไฟล์ก่อนสรุปผล และตรวจ Preview บน Pages แยกอีกครั้งเพราะ E2E ในเครื่องใช้ Nuxt แบบ Node
