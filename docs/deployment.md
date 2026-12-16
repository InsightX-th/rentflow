# เผยแพร่ RentFlow จาก GitHub ไป Cloudflare Pages

[กลับไป README](../README.md) · [ตัวแปรแวดล้อม](environment.md) · [ดูแลระบบ](operations.md)

## แบ่งบริการก่อนเริ่ม

| ตำแหน่ง | สิ่งที่รัน | สิ่งที่ต้องเข้าถึง |
| --- | --- | --- |
| Cloudflare Pages | Nuxt SSR, ไฟล์เว็บ และ Worker สำหรับ `/api/auth/*` กับ `/api/proxy/*` | URL ของ NestJS ผ่าน HTTPS |
| เซิร์ฟเวอร์ Node.js หรือ container | NestJS, Prisma Client, Chrome/Chromium และงานแจ้งเตือนตามรอบ | PostgreSQL, Turnstile และบริการที่เปิดใช้ |
| PostgreSQL | ข้อมูลธุรกิจ ผู้ใช้ เซสชัน และสิทธิ์ | จำกัดการเชื่อมต่อให้บริการและงานดูแลที่จำเป็น |

คู่มือนี้ใช้ [Pages Git integration](https://developers.cloudflare.com/pages/get-started/git-integration/) ตามเป้าหมายของโปรเจกต์ เอกสาร [Nuxt บน Cloudflare](https://developers.cloudflare.com/pages/framework-guides/deploy-a-nuxt-site/) แนะนำ Workers สำหรับโปรเจกต์ใหม่ ถ้าเลือก Pages ให้ใช้ค่าด้านล่างสำหรับโครงสร้าง monorepo นี้

## 1. เตรียม GitHub

- ตรวจ `git status --short` และ `git diff --cached` ก่อน push ให้รวมซอร์สของทั้งสาม workspace, lockfile, Prisma schema และ migration ที่เกี่ยวข้อง ตรวจไฟล์ที่ยังไม่ถูกติดตามด้วย
- ตรวจว่าไม่มีไฟล์ environment จริง คีย์ผู้ให้บริการ ข้อมูลลูกค้า ฐานใน `.data` หรือผล build ติดไปกับ commit ตรวจ [ไฟล์ตัวอย่าง](../apps/.env.example) ให้เหลือเฉพาะค่าตัวอย่าง
- รัน [ชุดทดสอบ](testing.md) ในสภาพแวดล้อมแยก แล้ว push สาขาที่ต้องการใช้จริงไปยัง GitHub ก่อนเลือกสาขาใน Pages
- ใน Cloudflare เลือกสร้างโปรเจกต์ Pages จาก Git เชื่อมเฉพาะ repository ที่ต้องใช้ และกำหนด production branch เช่น `main` ดู [การเชื่อม GitHub](https://developers.cloudflare.com/pages/configuration/git-integration/github-integration/)

## 2. เตรียม API ก่อนเปิดเว็บ

กำหนดค่าฝั่ง API ตาม [Environment](environment.md) ให้ `WEB_ORIGIN` ตรงกับ URL เว็บจริง กำหนด `NODE_ENV=production` ให้ process ที่รัน API และเตรียม HTTPS ที่ส่งต่อ path `/api` ไปยัง NestJS

```bash
pnpm install --frozen-lockfile
pnpm db:generate
pnpm build:api
```

สำหรับฐานใหม่ ตรวจ `DATABASE_URL` แล้วรัน `pnpm --filter @rentflow/api prisma:deploy` และ `pnpm db:seed` หนึ่งครั้ง สำหรับฐานเดิมให้สำรองข้อมูลและทำตาม [ขั้นตอนอัปเกรดและหมุนกุญแจ](#กุญแจเข้ารหัสและการอัปเกรด) ก่อนเริ่ม API รุ่นใหม่

```bash
pnpm --filter @rentflow/api start
```

ให้ตัวจัดการ process ดูแลการเริ่มใหม่เมื่อเครื่องรีสตาร์ต เก็บ `apps/api/assets/fonts/NotoSansThai.ttf` ไว้ตามโครงสร้างเดิมและติดตั้ง Chrome/Chromium สำหรับ PDF ถ้าใช้หลาย instance ให้ตรวจการทำงานของตัวส่งอีเมลและการจำกัดคำขอร่วมกันก่อนเพิ่มจำนวนเครื่อง

## 3. ตั้งค่า Pages

ใช้ [build system](https://developers.cloudflare.com/pages/configuration/build-image/) รุ่น 3 และ build จาก root เพื่อให้ pnpm มองเห็น [ทุก workspace](https://developers.cloudflare.com/pages/configuration/monorepos/) เลือกกำหนดเองหาก preset เติมคำสั่งที่ต่างออกไป

| ช่อง | ค่าที่ใช้ |
| --- | --- |
| Root directory | เว้นว่างเพื่อใช้ root ของ Git repository |
| Build command | `pnpm --filter @rentflow/shared build && pnpm build:web` |
| Build output directory | `apps/web/dist` |
| `NODE_VERSION` | `26.13.0` ตรงกับรุ่นที่ใช้ตรวจ build ในเครื่อง หรือรุ่นที่ผ่านการทดสอบตาม engines ของโปรเจกต์ |
| `PNPM_VERSION` | `10.33.2` |
| `NITRO_PRESET` | `cloudflare_pages` |
| `COMPATIBILITY_DATE_CLOUDFLARE` | `2026-08-04` สำหรับการ build ด้วย Nitro |
| `NUXT_API_BASE` | ตัวอย่าง `https://api.example.com/api` เปลี่ยนเป็น URL จริงก่อน build |
| `NUXT_PUBLIC_TURNSTILE_SITE_KEY` | site key สำหรับโดเมนเว็บของ environment นั้น |

กำหนด compatibility date ของ Pages Functions ทั้ง Production และ Preview ให้ตรงกับวันที่ที่ทดสอบไว้ข้างต้น ตรวจ [การรองรับ Node.js](https://developers.cloudflare.com/workers/runtime-apis/nodejs/) เมื่อต้องเปลี่ยนวันที่ ค่าของ Nitro ตอน build กับค่าของ runtime บน Cloudflare เป็นคนละส่วน

ตั้ง `NUXT_API_BASE` ให้ถูกต้องตั้งแต่ build และใช้ค่าเดียวกันหากกำหนดทับใน [runtime bindings](https://developers.cloudflare.com/pages/functions/bindings/) อย่าชี้ Preview ไปยัง API จริง ให้ใช้ API และฐานทดสอบแยกที่อนุญาตเฉพาะ origin ของ Preview ที่ต้องใช้ หรือปิดการ deploy สาขาที่ไม่ต้องการ

## 4. ตรวจผล build และ Preview

จาก root หลังติดตั้ง dependencies สามารถตรวจในเครื่องได้ด้วยคำสั่งนี้ โดยแทน URL และ site key ด้วยค่าของ Preview ก่อนทดสอบการเข้าสู่ระบบ

```bash
export NITRO_PRESET=cloudflare_pages
export COMPATIBILITY_DATE_CLOUDFLARE=2026-08-04
export NUXT_API_BASE=https://api.example.com/api
export NUXT_PUBLIC_TURNSTILE_SITE_KEY=YOUR_PUBLIC_SITE_KEY
pnpm --filter @rentflow/shared build && pnpm build:web
test -f apps/web/dist/_worker.js/index.js
test -f apps/web/dist/_routes.json
```

ตรวจว่า `apps/web/dist/nitro.json` ระบุ preset `cloudflare-pages` และ `config.cloudflare.nodeCompat` เป็น `true` ไดเรกทอรีผลลัพธ์ต้องมี [Worker สำหรับ Pages](https://developers.cloudflare.com/pages/functions/advanced-mode/) เพื่อรับคำขอฝั่งเซิร์ฟเวอร์ การใช้ `nuxt generate` จะไม่ให้ตัวกลางสำหรับเซสชันและ API ตามที่ระบบนี้ต้องใช้

- เปิดหน้าใน Preview ด้วยบัญชีทดสอบ ตรวจการเข้าสู่ระบบ รีโหลดหน้าโดยยังอยู่ในระบบ และออกจากระบบ
- ตรวจสิทธิ์อย่างน้อยสองบทบาท เปิดรายการงานและ PDF ภาษาไทย ลองรับเงินในฐานจำลอง และตรวจว่าหน้าส่วนตัวไม่ถูกแคชสาธารณะ
- ถ้าเจอ 502 ให้ตรวจ URL, DNS, TLS และการเข้าถึง API จาก Pages ถ้าเจอ 403 ตอน login ให้ตรวจ origin กับคู่คีย์ Turnstile ดู [คู่มือแก้ปัญหา](operations.md)

## กุญแจเข้ารหัสและการอัปเกรด

คีย์ AI ค่า header ลับ และคีย์อีเมลถูกเข้ารหัสก่อนเก็บลงฐาน ด้วย `RENTFLOW_ENCRYPTION_KEY` ซึ่งเป็นค่าสุ่ม 32 ไบต์แบบ hex 64 ตัว

- สร้างด้วย `openssl rand -hex 32` ใช้คนละค่าในแต่ละสภาพแวดล้อม
- เก็บสำเนาแยกจากฐานข้อมูลและไฟล์สำรอง ถ้าหาย ต้องกรอกคีย์ AI และ Resend ใหม่
- ไม่ใส่ในตัวแปรที่เบราว์เซอร์อ่านได้ และไม่บันทึกลง Git

### อัปเกรดระบบที่มีข้อมูลอยู่แล้ว

1. สำรองฐานข้อมูลและทดลองกู้คืน แล้วหยุด API ทุก instance
2. ตั้ง `RENTFLOW_ENCRYPTION_KEY` ให้ API และตรวจว่า `DATABASE_URL` ชี้ฐานที่ต้องการ
3. รันตามลำดับ หยุดทันทีถ้าคำสั่งใดล้มเหลว

   ```bash
   pnpm db:generate
   pnpm --filter @rentflow/api prisma:deploy
   pnpm --filter @rentflow/api credentials:protect
   ```

4. เริ่ม API รุ่นใหม่ก่อนเว็บ

`credentials:protect` เข้ารหัสคีย์ที่ยังเก็บแบบเดิม รันซ้ำด้วยกุญแจเดิมได้ ถ้ายังไม่เคยบันทึกคีย์ให้ข้าม

### หมุนกุญแจ

หยุด API ตั้งกุญแจใหม่เป็น `RENTFLOW_ENCRYPTION_KEY` และส่งกุญแจเดิมผ่าน `RENTFLOW_PREVIOUS_ENCRYPTION_KEY` ให้เฉพาะคำสั่ง `credentials:protect` เมื่อสำเร็จให้ลบค่าเดิมออกแล้วเริ่ม API ด้วยกุญแจใหม่ เก็บกุญแจเก่าไว้ตราบที่ยังต้องกู้ไฟล์สำรองรุ่นนั้น

## ย้อนรุ่น

เลือก deployment เว็บที่เคยผ่านการตรวจและยังใช้กับ API ปัจจุบันได้ การย้อนเว็บบน Pages ไม่เปลี่ยนเวอร์ชัน API หรือฐานข้อมูล หากต้องย้อน schema หรือกุญแจ ให้หยุดการบันทึกรายการและวางแผนกู้ข้อมูลตาม [คู่มืออัปเกรด](#กุญแจเข้ารหัสและการอัปเกรด) ก่อนเปิดใช้งานอีกครั้ง
