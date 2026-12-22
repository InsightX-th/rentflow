# API ของ RentFlow

[กลับไป README](../README.md) · [สถาปัตยกรรม](architecture.md) · [สิทธิ์และเซสชัน](security.md)

NestJS ใช้ prefix `/api` ค่าเริ่มต้นในเครื่องคือ `http://127.0.0.1:4300/api` ตารางด้านล่างแสดง path ต่อจาก prefix นี้ ฝั่งเบราว์เซอร์ใช้ [ตัวกลางของ Nuxt](web.md) เช่น `GET /api/proxy/projects` ไปยัง `GET /api/projects`

## เส้นทางหลัก

| ส่วน | ตัวอย่าง method และ path | ซอร์ส |
| --- | --- | --- |
| บัญชี | `POST /auth/login`, `GET /auth/me`, `POST /auth/logout` | [Auth](../apps/api/src/auth/auth.controller.ts) |
| ผู้ใช้และสิทธิ์ | `GET /users`, `PATCH /users/:id`, `PUT /roles/:role`, `PUT /company` | [Users](../apps/api/src/users/users.controller.ts), [Settings](../apps/api/src/settings/settings.controller.ts) |
| ภาพรวม | `GET /dashboard/stats`, `GET /workspace/search?q=...`, `GET /workspace/alerts` | [Dashboard](../apps/api/src/dashboard/dashboard.controller.ts), [Workspace](../apps/api/src/operations/workspace.controller.ts) |
| ลูกค้าและโปรเจกต์ | `GET /customers/:id/summary`, `POST /projects`, `GET /projects/:id/pricing`, `PUT /projects/:id/milestones` | [Customers](../apps/api/src/customers/customers.controller.ts), [Projects](../apps/api/src/projects/projects.controller.ts) |
| จองและเบิกคืน | `GET /rentals/availability`, `POST /rentals`, `POST /rentals/:id/checkout`, `POST /rentals/:id/return`, `POST /rentals/scan` | [Rentals](../apps/api/src/rentals/rentals.controller.ts) |
| คลัง | `GET /inventory/stock`, `POST /inventory/moves`, `GET /inventory/warehouses` | [Inventory](../apps/api/src/inventory/inventory.controller.ts) |
| เอกสาร | `POST /rentals/quotations/from-project/:projectId`, `GET /rentals/contracts/:id/pdf`, `GET /projects/:id/checklist/pdf` | [Rental documents](../apps/api/src/rentals/rental-documents.controller.ts) |
| การเงิน | `GET /invoices/summary`, `POST /invoices/:id/payments`, `GET /invoices/payments/:id/pdf` | [Invoices](../apps/api/src/invoices/invoices.controller.ts) |
| รายงาน | `GET /reports/:name`, `GET /reports/:name/pdf` | [Reports](../apps/api/src/reports/reports.controller.ts) |
| ผู้ช่วยและอีเมล | `POST /assistant/chat`, `PUT /ai-provider`, `PUT /mail-settings`, `PUT /me/mail` | [Assistant](../apps/api/src/assistant), [Mail](../apps/api/src/mail) |

## Route ทั้งหมด

153 route จาก [controllers](../apps/api/src) path ในคอลัมน์กลางต่อจาก path หลัก คอลัมน์ขวาคือส่วนที่ต้องมีสิทธิ์ใน [permissions.ts](../apps/api/src/auth/permissions.ts) โดย `GET` ต้องการระดับ `READ` และ method อื่นต้องการ `WRITE`

| Path หลัก | Method และ path ย่อย | สิทธิ์ |
| --- | --- | --- |
| `/activity` | `GET /` | `activity` อ่านอย่างเดียว |
| `/ai-provider` | `GET, PUT, DELETE /` · `POST /models` · `GET, POST /skills` · `PATCH, DELETE /skills/:id` | `OWNER` · ปลายทาง AI และ skill — `POST /models` ให้ API บนเซิร์ฟเวอร์ถามรายชื่อโมเดล (ไม่ใช่เบราว์เซอร์) ต่อไม่ได้ภายใน 8 วินาทีตอบ 422 พร้อมที่อยู่ที่ติดต่อไม่ได้ (ไม่ใช้ 5xx เพราะ Cloudflare อาจแทนเนื้อหาจนข้อความหาย) |
| `/assistant` | `GET /` · `POST /chat` · `POST /actions/:id/confirm` · `POST /actions/:id/reject` | `assistant` · ถามเป็น POST จึงต้องมีสิทธิ์เขียน; `chat` ตอบ `{ reply, actions }` โดย `actions` คือข้อเสนอแก้ข้อมูลที่ยังไม่บันทึก — `confirm` ทำได้เฉพาะเจ้าของข้อเสนอ ครั้งเดียว ภายใน 10 นาที (404 ไม่ใช่ของตัวเอง, 403 ไม่มีสิทธิ์แล้ว, 409 ทำไปแล้ว ยกเลิก หรือหมดอายุ, 422 เส้นปลายทางปฏิเสธพร้อมข้อความของเส้นนั้น) |
| `/auth` | `POST /login` · `POST /logout` · `GET /me` | เข้าสู่ระบบ จำกัด 10 ครั้งต่อนาที |
| `/catalog` | `GET, POST /categories` · `PATCH, DELETE /categories/:id` · `GET, POST /kits` · `PATCH /kits/:id` | `equipment` |
| `/company` | `GET, PUT /` · `PUT /rules` · `GET, PUT /logs` · `GET /logs/expired` | `OWNER` · ข้อมูลบริษัท กฎราคาหลายวัน และจำนวนวันที่เก็บประวัติ |
| `/customers` | `GET, POST /` · `GET, PATCH, DELETE /:id` · `GET /:id/summary` | `customers` |
| `/dashboard` | `GET /operations` · `GET /overview` · `GET /revenue-trend` · `GET /stats` · `GET /upcoming` | ผู้ใช้ที่ล็อกอิน ผลกรองตามสิทธิ์ · `revenue-trend` ใช้สิทธิ์ `reports` |
| `/equipment` | `GET, POST /` · `GET /options` · `GET, PATCH, DELETE /:id` · `POST /:id/images` · `GET, DELETE /:id/images/:imageId` · `PATCH /:id/images/:imageId/cover` | `equipment` |
| `/inspections` | `GET, POST /` | `inspections` |
| `/inventory` | `GET /board` · `PATCH /board/:projectId` · `GET, POST /moves` · `GET /stock` · `GET, POST /warehouses` · `PATCH /warehouses/:id` | `inventory` |
| `/inventory/units` | `GET, POST /` · `PATCH /:id` · `POST /generate-codes` · `GET /labels` | `inventory` |
| `/invoices` | `GET, POST /` · `GET, PATCH /:id` · `POST /:id/payments` · `GET /:id/pdf` · `POST /expenses` · `DELETE /expenses/:id` · `GET /payments` · `GET /payments/:id/pdf` · `GET, POST /project/:id` · `GET /summary` | `invoices` |
| `/mail-settings` | `GET, PUT /` · `POST /test` | `OWNER` · Resend |
| `/maintenance` | `GET, POST /` · `PATCH /:id` | `maintenance` |
| `/me/mail` | `GET, PUT /` | ผู้ใช้ที่ล็อกอิน เฉพาะของตัวเอง |
| `/projects` | `GET, POST /` · `GET, PATCH, DELETE /:id` · `GET /:id/activity` · `GET /:id/checklist/pdf` · `GET /:id/equipment` · `PUT /:id/milestones` · `GET /:id/pricing` · `GET /managers` | `projects` |
| `/rentals` | `GET, POST /` · `GET, PATCH /:id` · `POST /:id/cancel` · `POST /:id/checkout` · `POST /:id/return` · `GET /availability` · `POST /kits` · `POST /scan` | `rentals` |
| `/rentals/contracts` | `GET, POST /` · `GET, PATCH /:id` · `POST /:id/acceptance` · `GET /:id/pdf` | `rentals` |
| `/rentals/quotations` | `GET, POST /` · `GET, PATCH /:id` · `GET /:id/pdf` · `POST /from-project/:projectId` | `rentals` |
| `/reports` | `GET /:name` · `GET /:name/pdf` | `reports` อ่านอย่างเดียว |
| `/roles` | `GET /` · `PUT /:role` | `OWNER` |
| `/sign-ins` | `GET /` · `GET /active` | `OWNER` · คนที่ล็อกอินอยู่ตอนนี้ (หนึ่งแถวต่อบัญชี IP และอุปกรณ์) และประวัติเข้าสู่ระบบ: บัญชี เวลา ผล IP ประเทศ อุปกรณ์ เบราว์เซอร์ |
| `/subrentals` | `GET, POST /` · `PATCH /:id` | `subrentals` |
| `/suppliers` | `GET, POST /` · `PATCH, DELETE /:id` | `suppliers` |
| `/tasks` | `GET, POST /` · `PATCH, DELETE /:id` · `GET /assignees` | `tasks` |
| `/team` | `GET, POST /` · `PATCH, DELETE /:id` · `GET /members` | `team` |
| `/time` | `GET /` · `GET /active` · `POST /clock-in` · `POST /clock-out` | `time` |
| `/transport` | `GET, POST /` · `PATCH /:id` · `GET, POST /vehicles` · `PATCH /vehicles/:id` | `transport` |
| `/users` | `GET, POST /` · `GET, PATCH /:id` | `OWNER` |
| `/workspace` | `GET /alerts` · `GET /badges` · `GET /brand` · `GET /kpis/:page` · `GET /search` | ผู้ใช้ที่ล็อกอิน ผลกรองตามสิทธิ์ |

## ตัวอย่างรับชำระหนึ่งงวด

`POST /api/invoices/:id/payments` ใช้รหัสใบแจ้งหนี้ใน path และระบุจำนวนเงินเป็นบาท ทศนิยมไม่เกินสองตำแหน่ง

```json
{
  "amount": "1250.10",
  "method": "TRANSFER",
  "paidAt": "2026-12-16",
  "requestId": "389af3f6-2721-4903-9c00-b60efb8ccc38"
}
```

สร้าง UUID v4 ใหม่สำหรับแต่ละงวด หากคำตอบขาดหายให้ลองด้วยรหัสและรายละเอียดเดิม ระบบล็อกใบแจ้งหนี้ ตรวจยอดสะสม และค้นการชำระเดิมภายใต้ใบเดียวกัน เลขอ้างอิงธนาคาร `reference` เป็นคนละช่องกับ `requestId` ดู [PaymentDto](../apps/api/src/invoices/invoice.dto.ts)

## วันที่ รายงาน และข้อผิดพลาด

- อุปกรณ์ (`/equipment`) มี `promoRate` ค่าเช่าโปรโมชันต่อวัน ต้องน้อยกว่า `dailyRate` ถ้ามีค่า การจอง ใบเสนอราคา รายงาน และชุดอุปกรณ์คิดด้วยราคานี้แทน (`rentalRate` ใน `projects/pricing.ts`) ส่ง `null` เพื่อเลิกโปร
- สินค้าเดียวหลายสภาพ: แต่ละสภาพเป็นอุปกรณ์ 1 รุ่นที่มี `conditionPercent` ของตัวเอง (บังคับตอนสร้าง และแก้เป็น `null` ไม่ได้ ได้ 400 "กรุณาระบุสภาพสินค้า (%)") และชี้ `parentId` ไปที่สินค้าหลักได้ลึกชั้นเดียว `GET /equipment?rootOnly=true` คืนเฉพาะสินค้าหลักพร้อม `variants` และค้นหาเจอจากสภาพใดก็ได้ ลบสินค้าหลักที่ยังมีสภาพอื่นได้ 409
- รูปสภาพสินค้า: `POST /equipment/:id/images` (multipart ช่อง `file`, PNG/JPG/WebP ตรวจจากเนื้อไฟล์ ไม่เกิน 10MB, 20 รูปต่อรุ่น), `GET /equipment/:id/images/:imageId` (ส่งไฟล์หลังตรวจ session), `PATCH .../cover` ย้ายเป็นรูปปก, `DELETE .../:imageId` เก็บใน S3 bucket ส่วนตัว ไม่มี URL สาธารณะ
- `subcategory` หมวดหมู่ย่อยแบบข้อความ, `spec` คุณสมบัติสินค้าเป็นรายการ `[{ name, value }]` (ชื่อ ≤80 ค่า ≤200 ตัวอักษร สูงสุด 50 รายการ รูปแบบอื่นได้ 400) ฟอร์มส่งค่าเดียวกันให้ทุกสภาพ `GET /equipment/options` คืน `subcategories` แยกตามหมวด และ `attributes` ชื่อคุณสมบัติที่เคยใช้
- `rateType` บอกวิธีคิด `dailyRate`: `DAILY` (ค่าเริ่มต้น) คิดต่อวันคูณตัวคูณวันเช่า, `FLAT` เหมาจ่ายครั้งเดียวต่อการจอง ไม่คูณวัน (`bookingPrice` ใช้ตัวคูณ 1) บรรทัดใบเสนอราคาจะเขียน "เหมาจ่าย"
- `slug` คือชื่อสินค้าใน URL (a-z 0-9 และขีด -) ไม่ซ้ำกัน ใส่ได้เฉพาะสินค้าหลัก ใส่ที่สภาพย่อยได้ 400 ซ้ำได้ 409 ค้นหาในรายการด้วย slug ได้
- `POST /equipment/products` (สร้าง) และ `PUT /equipment/products/:id` (แก้ทั้งชุดจากสินค้าหลัก) รับ multipart: ช่อง `product` เป็น JSON (ข้อมูลร่วม, `conditions[]` ที่มี `cover`/`gallery` เป็น `{ file: n }` หรือ `{ image: id }`, `removedConditionIds`) และช่อง `files` ไม่เกิน 60 ไฟล์ 10MB ต่อไฟล์ รวม 90MB อัปโหลดรูปก่อนแล้วเขียนทุกแถวใน transaction เดียว พังตรงไหนก็ไม่มีอะไรถูกบันทึกและรูปที่อัปโหลดถูกลบคืน รูปเดิมที่ไม่ได้ส่งกลับมาถูกลบ
- `GET /equipment/options` คืนยี่ห้อ รุ่น และหมวดหมู่ที่ใช้อยู่ (รวมหมวดที่สร้างไว้ใน `/catalog/categories`) ให้ฟอร์มแสดงเป็นตัวเลือก
- `DELETE /catalog/categories/:id` ลบหมวดได้เฉพาะเมื่อไม่มีอุปกรณ์ใช้ ไม่งั้นได้ 409
- อุปกรณ์รายชิ้นมี `conditionPercent` เป็นสภาพเครื่องแบบจำนวนเต็ม 0 ถึง 100 ส่งได้ทั้งตอน `POST /inventory/units` และ `PATCH /inventory/units/:id` ส่ง `null` เมื่อยังไม่ได้ประเมิน ค่านอกช่วงหรือมีทศนิยมได้ 400
- รายงานต้องส่ง `from` และ `to` เป็น `YYYY-MM-DD` โดยนับรวมทั้งสองวันตามเวลาไทย เช่น `GET /api/reports/revenue?from=2026-12-01&to=2026-12-31` ดู [รายชื่อรายงาน](../packages/shared/src/reports.ts) และช่วงเวลาที่แต่ละรายงานใช้
- API จำกัด JSON ที่ 800 KB และใช้ ValidationPipe กับ DTO ที่กำหนดไว้ การเพิ่มช่องในฟอร์มต้องตรวจทั้งชนิดข้อมูลและ DTO
- `400` ตรวจรูปแบบข้อมูล · `401` ตรวจเซสชัน · `403` ตรวจสิทธิ์ ต้นทาง หรือ Turnstile · `409` โหลดสถานะล่าสุดก่อนลองอีกครั้ง · `429` ชะลอคำขอ
- เมื่อแก้ endpoint ให้เพิ่มกรณีสำเร็จ ปฏิเสธ และส่งซ้ำตามความเหมาะสมใน [ชุดทดสอบ API](../apps/api/test)
