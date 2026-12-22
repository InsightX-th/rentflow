# RentFlow — แนวทางพัฒนา

<!-- ตรวจทานล่าสุด 2026-12-16. เก็บไว้ไม่เกิน 200 บรรทัด: รายละเอียดอยู่ใน docs/, ที่นี่มีเฉพาะสิ่งที่ต้องรู้ทุก session.
     ไม่สร้าง CLAUDE.md แยกในแต่ละ app. -->

ระบบบริหารงานเช่าอุปกรณ์ เป็น pnpm monorepo: Nuxt 4 เรียก NestJS 11 ผ่าน proxy และเก็บข้อมูลใน PostgreSQL ด้วย Prisma 6 โปรเจกต์นี้ไม่ใช้ Supabase, MinIO และ WordPress

| แก้เรื่อง | อ่านก่อน | Agent |
| --- | --- | --- |
| หน้าจอ `apps/web` | [Web](../docs/web.md) | `web-erp` |
| API และฐานข้อมูล `apps/api` | [API](../docs/api.md), [Security](../docs/security.md) | `api-backend` |
| ราคา สถานะ บทบาท รายงาน `packages/shared` | [Architecture](../docs/architecture.md) | `shared-contract` |
| Build, Cloudflare Tunnel, systemd, กุญแจ | [Deployment](../docs/deployment.md) | `deploy-ops` |
| ตรวจก่อน commit | [Testing](../docs/testing.md) | `code-reviewer` |

## คำสั่ง

รันจาก root ด้วย pnpm เท่านั้น

```bash
pnpm dev                # เริ่ม DB ใน .data (ถ้ามี) แล้วเปิด Web :3000 และ API :4300
pnpm lint
pnpm typecheck          # build shared ให้ก่อน
pnpm test               # unit ของ shared, web, api
pnpm test:full          # ทุกชุดรวมเบราว์เซอร์ ใช้เวลาราว 6 นาที
pnpm db:migrate         # สร้าง migration ใหม่หลังแก้ schema
```

รันเฉพาะชุดหลังแก้โค้ด ต้อง `pnpm build` ก่อน เพราะ integration และ e2e เปิดไฟล์ที่ build แล้ว:

```bash
pnpm --filter @rentflow/api test:integration
pnpm --filter @rentflow/api test:e2e
```

## ห้ามทำ

- ห้ามพิมพ์ คัดลอก หรือ commit ค่าใน `.env` ที่ root และไฟล์ใน `.data/` (ฐานข้อมูลกับสำเนาสำรอง)
- ห้ามลบ `RENTFLOW_OWNER_EMAIL` และ `RENTFLOW_OWNER_PASSWORD` ออกจาก `.env` ที่ root ในเครื่องพัฒนา เจ้าของโปรเจกต์ให้คงไว้
- ห้ามแก้ migration ที่ลงฐานแล้ว ให้เพิ่มโฟลเดอร์ใหม่ใน `apps/api/prisma/migrations`
- ห้ามลบหรือสร้างฐานพัฒนาใหม่โดยไม่ได้สำรองไว้ใน `.data/` และทดลองกู้คืนก่อน
- ห้ามรันชุด integration กับ e2e พร้อมกัน ทั้งสองชุดลบและสร้างฐาน `rentflow_workflow_test` เดียวกัน
- ห้าม push หรือ deploy จนกว่าผู้ใช้จะสั่ง และห้ามหยุด dev server ที่ผู้ใช้เปิดไว้
- ห้ามใช้ `nuxt generate` ระบบต้องมี server สำหรับเซสชันและ proxy

## มาตรฐานโค้ด

ESLint บังคับ 5 ข้อแรก

- arrow function เท่านั้น ใช้ `const` หรือ `let` ห้าม `var`
- ห้าม `any`
- ไฟล์ Vue เรียง `<template>` แล้ว `<script setup lang="ts">` แล้ว `<style>`
- TypeScript ทุกไฟล์ รวม test และ config ไม่เพิ่ม `.js` หรือ `.cjs`
- comment เป็นภาษาอังกฤษ อธิบายเหตุผล ข้อความที่ผู้ใช้เห็นเป็นภาษาไทย รวมถึง error จาก API
- หาของเดิมก่อนเขียนใหม่ รายการอยู่ใน [Web](../docs/web.md#ของที่มีให้ใช้แล้ว)

## Shared

- Web อ่าน `packages/shared/src` ส่วน API อ่าน `dist` แก้แล้วต้องรัน `pnpm --filter @rentflow/shared build`
- ราคา VAT ส่วนลด และตัวคูณวันเช่า คำนวณด้วย `quotationAmounts` และ `rentalMultiplier` ที่นี่เท่านั้น ฟอร์ม API และ PDF ต้องได้ยอดเดียวกัน
- สถานะโปรเจกต์ใช้ `PROJECT_STAGES` ชื่อรายงานใช้ `REPORTS`

## API

- prefix `/api` ทุก route ต้องล็อกอิน ยกเว้นที่ใส่ `@Public()`
- สิทธิ์มาจาก segment แรกของ path ใน `auth/permissions.ts` resource ที่ไม่อยู่ในตารางเข้าได้เฉพาะ `OWNER` ดังนั้น endpoint การเงินต้องอยู่ใต้ `/invoices`
- path เดียวกันแต่ข้อมูลมีหลายส่วน ต้องกรองตามสิทธิ์ด้วย `canAccess` เช่น ค่าแรง ยอดเงิน และข้อมูลติดต่อลูกค้า
- ValidationPipe ปฏิเสธ field ที่ไม่มีใน DTO เพิ่มช่องในฟอร์มต้องเพิ่ม DTO ด้วย
- รายการที่เปลี่ยนสต็อก การจอง หรือเงิน ต้องอยู่ใน `$transaction` และ `lockRow` แถวแม่ก่อนอ่านยอด
- เลื่อนสถานะโปรเจกต์อัตโนมัติด้วย `advanceProject` ซึ่งเดินหน้าอย่างเดียว
- เงินใช้ `Prisma.Decimal` ยอดค้างใช้ `invoiceBalance` และเกินกำหนดใช้ `overdueInvoices` จาก `invoices/balance.ts`
- วันและช่วงวันที่ยึดเวลาไทย ใช้ `dayWindow` และ `billingDay` ไม่เทียบกับ `new Date()` ตรง ๆ
- คีย์ของบริการภายนอกเข้ารหัสด้วย `common/credentials.ts` และไม่ส่งกลับทาง API ส่งได้แค่ `hasKey`
- ผู้ช่วย AI ใช้ทุก route ที่คนถามมีสิทธิ์ผ่าน `assistant/assistant-api.ts` และแก้ข้อมูลได้แค่ผ่านการ์ดที่คนกดยืนยัน แอปที่เชื่อมต่อผ่าน MCP (`oauth/`) ใช้ token `rfa_…` ที่ `SessionGuard` จำกัดด้วย `agentMay` — route ใหม่ที่แตะผู้ใช้ สิทธิ์ กุญแจ หรือการตั้งค่าระบบต้องอยู่ใต้ resource ใน `AGENT_DENIED` ของ `auth/permissions.ts`
- `CleanTextGuard` ตรวจคำไม่เหมาะสมทุกคำขอ field ที่เป็นรหัสหรือ URL ให้เพิ่มใน `skipped`
- การรับเงินต้องรองรับ `requestId` เดิมโดยไม่เพิ่มงวดซ้ำ

## Web

- เรียก API ผ่าน `/api/proxy/*` เท่านั้น ใช้ `useFetch` ตอนโหลดหน้า และ `useAction` ตอนกดบันทึก
- ซ่อนปุ่มด้วย `can(resource, "write")` จาก `useCan` แล้วให้ API ตรวจซ้ำ หน้าใหม่ต้องเพิ่มใน `config/navigation.ts`
- ช่องตัวเลขใช้ `NumberInput` ช่องวันที่ใช้ `DateField` ไม่ใช้ `<UInput type="number">` เพราะค่าจะเปลี่ยนชนิดจนฟอร์มบันทึกไม่ได้
- เปิด PDF ด้วย `useDocument().view(...)` ตารางเวลาทุกแบบใช้ `ScheduleView`
- ชื่อ component ของ Nuxt UI ต้องเป็นของรุ่น 4 ชื่อเก่าอย่าง `UToggle` จะว่างเปล่าโดยไม่มี error

### หน้าตา

- สีตายตัว: primary `#004dff`, secondary `#43075d`, success `#00ab58`, error `#ff6161`, warning `#fffb00` กำหนดใน `assets/css/main.css`
- พื้นเหลืองใช้ตัวอักษร `#2b2800` เสมอ
- ตัวอักษรสีใช้ class `text-primary`, `text-error` ฯลฯ ซึ่งสลับเฉดให้อ่านออกทั้งสองโหมด
- ฟอนต์ K2D ขนาดเล็กสุด 13px (`text-xs`) ไม่ใช้ `text-[10px]` หรือ `text-[11px]`
- กล่องตัวเลขในหน้าเดียวกันต้องคนละสีและสีไม่เปลี่ยนตามค่า
- ปุ่มที่มีข้อความต้องมีพื้นหรือเส้นขอบ มี e2e ตรวจทั้งสองโหมด
- เขียนชื่อ class ของ Tailwind เต็มคำ ไม่ต่อ string
- ตรวจทุกหน้าที่ 390px และ 1440px ทั้งสว่างและมืด

## ทดสอบและส่งงาน

- พฤติกรรมใหม่ต้องมี test: สูตรอยู่ใน unit, สิทธิ์และธุรกรรมอยู่ใน `*.integration.test.ts`, ขั้นตอนบนหน้าจออยู่ใน `ui.e2e.test.ts`
- ดูทั้ง exit code และจำนวนที่ผ่าน ผล "no tests" ไม่นับว่าผ่าน
- test ใช้ฐานและกุญแจของตัวเอง ผ่านแล้วไม่ได้แปลว่าฐานพัฒนาลง migration แล้ว ให้ตรวจแยก
- commit message เป็นภาษาไทย ขึ้นต้นด้วย `feat:`, `fix:`, `style:`, `docs:` และรวมเฉพาะไฟล์ของงานนั้น
- เปลี่ยนพฤติกรรม route ตัวแปร หรือขั้นตอนติดตั้ง ต้องแก้เอกสารที่เกี่ยวข้องในรอบเดียวกัน:

| เปลี่ยน | แก้ที่ |
| --- | --- |
| route หรือ DTO | `docs/api.md` |
| component, composable, theme | `docs/web.md` |
| ตารางหรือวงจรงาน | `docs/architecture.md` |
| ตัวแปรแวดล้อม | `docs/environment.md` และ `.env.example` |
| สิทธิ์หรือข้อมูลที่ส่งออกนอกระบบ | `docs/security.md` |
| คำสั่งหรือความสามารถหลัก | `README.md` |
| กติกาที่ต้องรู้ทุก session | ไฟล์นี้ |
