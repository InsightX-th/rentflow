# สถาปัตยกรรม RentFlow

[กลับไป README](../README.md) · [Web](web.md) · [API](api.md)

## จากหน้าเว็บถึงฐานข้อมูล

1. Nuxt ประมวลผลหน้าแรกบนเซิร์ฟเวอร์ [middleware](../apps/web/app/middleware/auth.global.ts) เรียก [useAuth](../apps/web/app/composables/useAuth.ts) เพื่อโหลดผู้ใช้ก่อนแสดงหน้า ถ้ามีเซสชันฝั่ง SSR จะเรียก NestJS โดยตรง
2. เมื่อใช้งานในเบราว์เซอร์ คำขอเข้าสู่ระบบผ่าน `/api/auth/*` ส่วนข้อมูลงานผ่าน `/api/proxy/*` ตัวกลางใน [server/utils/api.ts](../apps/web/server/utils/api.ts) เลือกปลายทางจาก `runtimeConfig.apiBase` และส่งต่อคุกกี้เซสชัน
3. NestJS ลงทะเบียนตัวจำกัดคำขอ ตัวตรวจเซสชัน และตัวกรองข้อความใน [app.module.ts](../apps/api/src/app.module.ts) จากนั้น [ValidationPipe](../apps/api/src/main.ts) ตรวจข้อมูลตาม DTO ก่อนเข้า controller
4. Prisma อ่านและเขียน PostgreSQL ตาม [schema](../apps/api/prisma/schema.prisma) การรับเงินและการจองอุปกรณ์ใช้ transaction และล็อกแถวที่เกี่ยวข้อง ดู [workflow.ts](../apps/api/src/rentals/workflow.ts)

## วงจรงานเช่า

| ช่วงงาน | ข้อมูลที่เกี่ยวข้อง | จุดที่ต้องรักษา |
| --- | --- | --- |
| รับงานและเสนอราคา | ลูกค้า โปรเจกต์ วันจัดงาน ใบเสนอราคา | คำนวณราคาฝั่ง API ให้ตรงกับตัวอย่างในเว็บ |
| ยืนยันและเตรียมงาน | รายการจอง ชุดอุปกรณ์ ทีม รถ | ตรวจจำนวนที่ถูกจองพร้อมกันสูงสุดตลอดช่วงงาน |
| เบิกและรับคืน | อุปกรณ์รายชิ้น คลัง ประวัติเคลื่อนไหว | บันทึกเฉพาะจำนวนหรือรหัสเครื่องที่ทำรายการจริง |
| ออกเอกสารและรับเงิน | สัญญา ใบแจ้งหนี้ งวดรับเงิน ค่าใช้จ่าย | ยอดสะสมตรงกับประวัติ รหัสคำขอเดิมต้องไม่เพิ่มงวดซ้ำ |

สถานะโปรเจกต์เรียงตาม `PROJECT_STAGES` ใน [Shared](../packages/shared/src/index.ts) ตั้งแต่ `INQUIRY` จนถึง `COMPLETED` และมี `CANCELLED` แยกต่างหาก สถานะโปรเจกต์ ใบแจ้งหนี้ และอุปกรณ์มีวงจรของตัวเอง

สถานะโปรเจกต์เดินหน้าเองผ่าน `advanceProject` ใน [workflow.ts](../apps/api/src/rentals/workflow.ts) และไม่ย้อนกลับ ผู้ใช้เปลี่ยนเองได้จากหน้าโปรเจกต์

| เหตุการณ์ | สถานะใหม่ |
| --- | --- |
| ส่งใบเสนอราคา | `QUOTED` |
| ลูกค้าอนุมัติใบเสนอราคา | `CONFIRMED` |
| เริ่มจัดของบนบอร์ดคลัง หรือเบิกออกบางส่วน | `PREPARING` |
| เบิกออกครบ | `DISPATCHED` |
| รับคืนครบ | `RETURNED` |
| ส่งใบแจ้งหนี้หลังรับคืนแล้ว | `INVOICED` |

## ตารางข้อมูล

ดูทุกช่องได้ใน [schema.prisma](../apps/api/prisma/schema.prisma)

| กลุ่ม | Model |
| --- | --- |
| ผู้ใช้และสิทธิ์ | `User`, `Session`, `RolePermission`, `ActivityLog`, `SignIn` (ประวัติเข้าสู่ระบบ ครั้งละหนึ่งแถว) |
| ลูกค้าและคู่ค้า | `Customer`, `Supplier` |
| อุปกรณ์และคลัง | `Category`, `Equipment` (slug ของสินค้าที่แถวแม่, หมวดหมู่ย่อย `subcategory`, คุณสมบัติ `spec` [{name, value}], `rateType` ต่อวันหรือเหมาจ่าย, ราคาปกติ/โปร `dailyRate`/`promoRate`, สภาพ `conditionPercent`, สภาพอื่นของสินค้าเดียวกันผ่าน `parentId`), `EquipmentImage` (รูปใน S3), `EquipmentUnit` (มีสภาพเครื่อง `conditionPercent` 0–100 ต่อชิ้น), `EquipmentKit`, `EquipmentKitItem`, `Warehouse`, `StockMove` |
| งานและการจอง | `Project`, `Reservation`, `ReservationUnit`, `Task` |
| ทีม รถ และเวลา | `Assignment`, `Vehicle`, `TransportTrip`, `TimeLog` |
| ซ่อม ตรวจ และเช่าช่วง | `MaintenanceLog`, `Inspection`, `Subrental` |
| เอกสารและการเงิน | `Quotation`, `Contract`, `Invoice`, `Payment`, `Expense` |
| การตั้งค่า (แถวเดียว) | `CompanyProfile`, `AiProvider`, `MailSettings` |
| AI และอีเมล | `AiSkill`, `AssistantAction` (ข้อเสนอแก้ข้อมูลของ AI ที่รอคนยืนยัน), `MailedAlert` |
| แอปที่เชื่อมต่อ (MCP) | `OAuthClient` (แอปที่ลงทะเบียนเอง), `OAuthRequest` (คำขอที่รอคนอนุญาตและ code), `OAuthGrant` (แอปที่คนอนุญาตพร้อม scope), `OAuthToken` (hash ของ access และ refresh token) |

`BookingRequest` เก็บคำขอจองออนไลน์เดิมไว้ ฟีเจอร์นี้ปิดอยู่จึงไม่มีโค้ดอ่านหรือเขียน และ `Document` ยังไม่มีหน้าจอใช้งาน

## แบ่งความรับผิดชอบ

- **Shared** เก็บชนิดข้อมูลและสูตรที่ทั้งสองฝั่งใช้ร่วมกัน เช่น [ใบเสนอราคา](../packages/shared/src/quotation.ts) และ [รายงาน](../packages/shared/src/reports.ts) ฝั่ง API โหลดไฟล์ที่คอมไพล์จากแพ็กเกจนี้ จึงต้อง build ใหม่หลังแก้
- **API** ควบคุมสิทธิ์ ความถูกต้องของธุรกรรม การออก PDF ด้วย Chromium และการส่งอีเมลตามรอบ ผู้ช่วย AI ใช้เครื่องมืออ่านข้อมูลตามสิทธิ์ของผู้ถาม
- **Web** จัดหน้าจอ ตรวจฟอร์ม แสดงคำอธิบายเมื่อบันทึกไม่ได้ และส่งข้อมูลผ่าน proxy รวมถึงไฟล์ PDF

## เมื่อต้องเพิ่มส่วนงานใหม่

เริ่มจากตารางสิทธิ์ใน [permissions.ts](../apps/api/src/auth/permissions.ts) แล้วตรวจ controller, DTO, migration, เมนู และชนิดข้อมูลฝั่งเว็บ หากข้อมูลไปปรากฏในการค้นหา แดชบอร์ด อีเมล รายงาน หรือ AI ให้ทดสอบผลลัพธ์แต่ละช่องทางด้วยบัญชีที่มีสิทธิ์ต่างกัน ดู [แนวทางทดสอบ](testing.md)
