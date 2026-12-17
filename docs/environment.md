# ตัวแปรแวดล้อม

[กลับไป README](../README.md) · [การเผยแพร่](deployment.md) · [การจัดการกุญแจ](deployment.md#กุญแจเข้ารหัสและการอัปเกรด)

## พัฒนาในเครื่อง

เริ่มจาก [.env.example](../.env.example) คัดลอกเป็น `.env` ที่ root เมื่อยังไม่มีไฟล์นี้ ถ้ามี `apps/.env` จากรุ่นก่อน ให้ย้ายด้วย `mv apps/.env .env` ปรับชื่อฐาน พอร์ต และบัญชีให้ตรงกับเครื่อง ตัวอย่างด้านล่างเป็นโครงสำหรับกรอกค่าเอง

```dotenv
DATABASE_URL=postgresql://USER:PASSWORD@127.0.0.1:5432/rentflow_dev
PORT=4300
WEB_ORIGIN=http://localhost:3000,http://127.0.0.1:3000
RENTFLOW_OWNER_EMAIL=owner@example.com
RENTFLOW_OWNER_PASSWORD=
```

อย่าใช้ค่า `USER` และ `PASSWORD` ตามตัวอย่าง หากใช้คลัสเตอร์ของ `pnpm db:start` ให้เปลี่ยนพอร์ตใน URL เป็น 55432 และสร้างฐานพัฒนาไว้ก่อน

ทั้งโปรเจกต์อ่าน `.env` ที่ root ไฟล์เดียว NestJS, migration, seed และชุดทดสอบโหลดทั้งไฟล์ ส่วน Nuxt หยิบเฉพาะ `NUXT_PUBLIC_TURNSTILE_SITE_KEY` และ `NUXT_API_BASE` ค่าใน environment มาก่อนค่าในไฟล์ แก้ค่าแล้วให้เริ่มโปรแกรมใหม่

## Web (Nuxt)

| ชื่อ | ค่าและการใช้งาน |
| --- | --- |
| `NUXT_API_BASE` | URL ของ NestJS รวม `/api` ค่าเริ่มต้น `http://127.0.0.1:4300/api` บนเครื่องจริงใช้ค่านี้เพราะ API อยู่เครื่องเดียวกัน |
| `NUXT_PUBLIC_TURNSTILE_SITE_KEY` | คีย์สาธารณะของ widget อ่านขณะ build ต้องตรงกับเว็บไซต์และ secret ฝั่ง API เมื่อเปลี่ยนให้ build ใหม่ |

ระบบจริงใช้ `.env` ที่ root ไฟล์เดียวผ่าน `EnvironmentFile` ของ systemd ดู [การเผยแพร่](deployment.md) ค่าที่ขึ้นต้น `NUXT_PUBLIC_` ถูกส่งถึงเบราว์เซอร์ ห้ามใส่ค่าลับในชื่อนี้

## NestJS และ PostgreSQL

| ชื่อ | ค่าและการใช้งาน |
| --- | --- |
| `DATABASE_URL` | PostgreSQL URL สำหรับ API, migration และ seed ตรวจปลายทางทุกครั้งก่อนปรับ schema |
| `NODE_ENV` | ใช้ `production` บนระบบจริงเพื่อบังคับ Secure cookie และปฏิเสธการเข้าสู่ระบบเมื่อขาด Turnstile secret |
| `API_HOST` / `PORT` | ค่าเริ่มต้น `127.0.0.1` และ `4300` เลือก interface ให้ตรงกับ reverse proxy หรือ container |
| `WEB_ORIGIN` | รายการ origin ที่ยอมรับ คั่นด้วยจุลภาค เช่น `https://rent.example.com` ไม่มี path หรือ slash ท้าย URL |
| `COOKIE_SECURE` | ตั้ง `true` เมื่อต้องการบังคับคุกกี้ผ่าน HTTPS ในสภาพแวดล้อมอื่นนอก production |
| `TURNSTILE_SECRET_KEY` | คีย์ลับคู่กับ site key ตรวจคำตอบที่ API ในเครื่องพัฒนาที่ไม่มี secret ระบบข้ามขั้นตอนนี้ |
| `RENTFLOW_ENCRYPTION_KEY` | ค่าสุ่ม 32 ไบต์แบบ hex 64 ตัว จำเป็นเมื่อบันทึกหรืออ่านคีย์ AI ค่า header ลับ หรือคีย์อีเมล |
| `RENTFLOW_PREVIOUS_ENCRYPTION_KEY` | เฉพาะงานหมุนกุญแจตาม [คู่มือย้ายข้อมูล](deployment.md#กุญแจเข้ารหัสและการอัปเกรด) |
| `CHROME_PATH` | ใช้เฉพาะชุด e2e: ตำแหน่ง Chrome หรือ Chromium ถ้าหาเองไม่พบ ระบบสร้าง PDF ไม่ใช้ค่านี้ |
| `S3_ENDPOINT` / `S3_REGION` / `S3_BUCKET` | ที่เก็บรูปสภาพสินค้าแบบ S3 (เครื่องจริงใช้ Garage ของ auditech `http://127.0.0.1:3920`, region `garage`, bucket `rentflow-media` แบบไม่เปิดสาธารณะ) ไม่ตั้งค่า = อัปโหลดรูปได้ 503 |
| `S3_ACCESS_KEY_ID` / `S3_SECRET_ACCESS_KEY` | key ของ bucket ข้างบน สิทธิ์อ่านเขียนเฉพาะ bucket นี้ |
| `MAIL_CHECK_MS` / `MAIL_DIGEST_HOUR` | รอบตรวจอีเมลทุก 300000 มิลลิวินาที และชั่วโมงเริ่มส่งสรุปตามเวลาไทย ค่าเริ่มต้น 8 |

เจ้าของตั้งค่าโมเดลและผู้ส่ง Resend ในหน้าตั้งค่า ให้ทดสอบปลายทางและผู้รับด้วยข้อมูลจำลองก่อนใช้งาน

## Seed และการทดสอบ

| ชื่อ | ใช้เมื่อ |
| --- | --- |
| `RENTFLOW_OWNER_EMAIL` / `RENTFLOW_OWNER_PASSWORD` | `pnpm db:seed` สร้างเจ้าของและคลังหลัก รหัสผ่านยาว 12–72 ไบต์ บนระบบจริงให้นำรหัสออกจาก environment หลังใช้ |
| `RENTFLOW_SEED_DEMO` / `RENTFLOW_DEMO_PASSWORD` | เปิดด้วย `true` เฉพาะฐานพัฒนาที่ต้องการข้อมูลตัวอย่าง รหัสผ่านยาว 12–72 ไบต์ |
| `TEST_DATABASE_URL` | PostgreSQL บน `127.0.0.1` หรือ `localhost` ชื่อฐาน `rentflow_workflow_test` ซึ่งถูกสร้างใหม่ทุกชุด ดู [Testing](testing.md) |
| `RESEND_API_URL` | ใช้เฉพาะการทดสอบที่ต้องชี้ไปยังบริการจำลอง |

อ้างอิง [Nuxt config](../apps/web/nuxt.config.ts), [การเริ่ม API](../apps/api/src/main.ts), [การสร้างบัญชี](../apps/api/prisma/seed.ts) และ [ระบบอีเมล](../apps/api/src/mail/mail.service.ts)
