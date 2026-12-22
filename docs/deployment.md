# เผยแพร่ RentFlow ผ่าน Cloudflare Tunnel

[กลับไป README](../README.md) · [ตัวแปรแวดล้อม](environment.md) · [ดูแลระบบ](operations.md)

## โครงสร้างบนเครื่อง

ทุกส่วนรันบนเซิร์ฟเวอร์เดียวกัน มีแค่ Nuxt ที่เปิดออกภายนอกผ่าน Cloudflare Tunnel ส่วน NestJS และ PostgreSQL ฟังบน `127.0.0.1` เท่านั้น

```text
ผู้ใช้ → Cloudflare (HTTPS) → cloudflared → nginx 172.16.85.251:443 → Nuxt 127.0.0.1:3040 → NestJS 127.0.0.1:4300/api → PostgreSQL 127.0.0.1:35432
แอป MCP → Cloudflare (HTTPS) → cloudflared → nginx 172.16.85.251:443 → NestJS 127.0.0.1:4300 (/mcp, /oauth/*, /.well-known/oauth-*)
```

| ส่วน | สิ่งที่รัน | หมายเหตุ |
| --- | --- | --- |
| `cloudflared` | connector ของ tunnel | กำหนด route ใน Zero Trust dashboard เช่น `rentflow.insightx.dev` → `https://172.16.85.251` |
| nginx | vhost `rentflow.insightx.dev` ส่งต่อไป `127.0.0.1:3040` | ให้ connector ทุกตัวใน LAN เข้าถึงได้ ไม่ใช่แค่ตัวที่อยู่เครื่องนี้ `client_max_body_size 100M` ให้บันทึกสินค้าพร้อมรูปหลายรูปได้ (เพดานอัปโหลดของ Cloudflare) |
| `rentflow-web` (systemd) | Nuxt SSR จาก `apps/web/.output` | เว็บ ตัวกลาง `/api/auth/*` และ `/api/proxy/*` |
| `rentflow-api` (systemd) | NestJS จาก `apps/api/dist` | สิทธิ์ ธุรกรรม PDF ด้วย chromium-headless-shell และงานแจ้งเตือนตามรอบ |
| Garage (S3) | bucket `rentflow-media` ใน Garage ของ auditech (`/etc/garage-auditech.toml`, S3 API `127.0.0.1:3920`) | รูปสภาพสินค้า ไม่เปิด website API ส่งไฟล์เองหลังตรวจ session key `rentflow` มีสิทธิ์เฉพาะ bucket นี้ |
| PostgreSQL | container แยกของ RentFlow | ข้อมูลธุรกิจ ผู้ใช้ เซสชัน และสิทธิ์ |

API ไม่ต้องมี hostname สาธารณะ เบราว์เซอร์เรียกผ่าน Nuxt เสมอ ยกเว้น MCP และ OAuth ที่ nginx ส่งตรงไป API ด้วย location ด้านล่าง ซึ่งต้องอยู่ใน vhost เดียวกันก่อน `location /` และส่ง IP จริงต่อเป็น `x-client-ip` ให้ตัวจำกัดคำขอนับแยกคน:

```nginx
location ~ ^/(mcp|oauth/|\.well-known/oauth-) {
    proxy_pass http://127.0.0.1:4300;
    proxy_http_version 1.1;
    proxy_set_header Host               $host;
    proxy_set_header X-Client-IP        $http_cf_connecting_ip;
    proxy_set_header X-Client-Country   $http_cf_ipcountry;
    proxy_set_header X-Forwarded-Proto  https;
    proxy_read_timeout                  300;
}
```

ที่อยู่ใน metadata ของ OAuth มาจากค่าแรกของ `WEB_ORIGIN` จึงต้องเป็นที่อยู่ที่ผู้ใช้เปิดจริง เช่น `https://rentflow.insightx.dev`

## 1. ตั้งค่า environment

ใช้ไฟล์ `.env` ที่ root เพียงไฟล์เดียว สร้างจาก [`.env.example`](../.env.example) NestJS และ Nuxt ตอน build อ่านไฟล์นี้โดยตรง ไม่ต้องมี `apps/.env` สิทธิ์ไฟล์ 600 ตาม [Environment](environment.md) อย่างน้อยต้องมี

- `DATABASE_URL`, `RENTFLOW_ENCRYPTION_KEY`, `TURNSTILE_SECRET_KEY`, `NUXT_PUBLIC_TURNSTILE_SITE_KEY`
- `NODE_ENV=production`, `API_HOST=127.0.0.1`, `PORT=4300`
- `WEB_ORIGIN` เป็น URL สาธารณะ เช่น `https://rentflow.insightx.dev`
- `NUXT_API_BASE=http://127.0.0.1:4300/api`

เพิ่ม hostname สาธารณะใน Turnstile widget ของ site key ที่ใช้ ไม่เช่นนั้นการเข้าสู่ระบบจะได้ 403

## 2. Build และเตรียมฐาน

`.env` ตั้ง `NODE_ENV=production` ไว้ ต้อง override ตอน install เพื่อให้ได้ devDependencies ที่ใช้ build

```bash
NODE_ENV=development pnpm install --frozen-lockfile
pnpm db:generate
pnpm build:api
pnpm build:web
```

`pnpm install` ดาวน์โหลด chromium-headless-shell สำหรับ PDF ลง `node_modules` ให้เอง ถ้า install ด้วย `CI` ให้รัน `pnpm --filter @rentflow/api pdf:browser` เพิ่ม ไม่ต้องติดตั้ง Chrome บนเครื่อง เก็บ `apps/api/assets/fonts/NotoSansThai.ttf` ไว้ตามโครงสร้างเดิม

สำหรับฐานใหม่รัน `pnpm --filter @rentflow/api prisma:deploy` และ `pnpm db:seed` หนึ่งครั้ง สำหรับฐานเดิมให้สำรองข้อมูลและทำตาม [ขั้นตอนอัปเกรดและหมุนกุญแจ](#กุญแจเข้ารหัสและการอัปเกรด) ก่อนเริ่ม API รุ่นใหม่ ห้ามใช้ `nuxt generate` เพราะระบบต้องมี server สำหรับเซสชันและ proxy

## 3. systemd

รันด้วย user เฉพาะของระบบ (เช่น `rentflow`) ที่เป็นเจ้าของ repository

```ini
# /etc/systemd/system/rentflow-api.service
[Service]
User=rentflow
WorkingDirectory=/var/www/rentflow/apps/api
EnvironmentFile=/var/www/rentflow/.env
ExecStart=/usr/bin/node dist/src/main.js
Restart=on-failure

# /etc/systemd/system/rentflow-web.service
[Service]
User=rentflow
WorkingDirectory=/var/www/rentflow/apps/web
EnvironmentFile=/var/www/rentflow/.env
Environment=NITRO_HOST=127.0.0.1
Environment=NITRO_PORT=3040
ExecStart=/usr/bin/node .output/server/index.mjs
Restart=on-failure
```

API อาจใช้เวลาราว 1 นาทีหลังเริ่มก่อนรับคำขอ ถ้าใช้หลาย instance ให้ตรวจการทำงานของตัวส่งอีเมลและการจำกัดคำขอร่วมกันก่อนเพิ่มจำนวน

## 4. Route ใน Cloudflare Tunnel

ใน Zero Trust → Networks → Tunnels → เลือก tunnel → Routes → Add published application

| ช่อง | ค่า |
| --- | --- |
| Subdomain / Domain | เช่น `rentflow` / `insightx.dev` |
| Path | เว้นว่าง |
| Service URL | `https://172.16.85.251` (IP ของเครื่องใน LAN ผ่าน nginx) |
| Disable TLS certificate verification | เปิด เพราะ nginx ใช้ cert self-signed |

ห้ามใช้ `localhost` เป็น Service URL เพราะ tunnel นี้มี connector หลายเครื่อง Cloudflare กระจายคำขอไปทุกตัว ตัวที่อยู่เครื่องอื่นจะหา `localhost:3040` ไม่เจอและตอบ 502 เป็นระยะ

DNS ถูกสร้างให้อัตโนมัติ ไม่ต้องแก้ config ของ `cloudflared` บนเครื่อง ถ้ากด route ก่อน service ขึ้น จะได้ 502 จนกว่า `rentflow-web` พร้อม

## 5. ตรวจหลังขึ้นระบบ

```bash
systemctl is-active rentflow-api rentflow-web
curl -I http://127.0.0.1:3040/login            # 200
curl -s http://127.0.0.1:4300/api/auth/me      # 401 เมื่อยังไม่เข้าสู่ระบบ
curl -I https://rentflow.insightx.dev/login    # 200 ผ่าน tunnel
```

- เข้าสู่ระบบ รีโหลดหน้าโดยยังอยู่ในระบบ และออกจากระบบ
- ตรวจสิทธิ์อย่างน้อยสองบทบาท เปิดรายการงานและ PDF ภาษาไทย และตรวจว่าหน้าส่วนตัวไม่ถูกแคชสาธารณะ
- ถ้าเจอ 502 ให้ตรวจ `rentflow-web` และ Service URL ของ route ถ้าเจอ 403 ตอน login ให้ตรวจ `WEB_ORIGIN` กับ hostname ของ Turnstile ดู [คู่มือแก้ปัญหา](operations.md)

## 6. อัปเดตรุ่น

```bash
git pull
NODE_ENV=development pnpm install --frozen-lockfile
pnpm db:generate && pnpm build:api && pnpm build:web
pnpm --filter @rentflow/api prisma:deploy
systemctl restart rentflow-api rentflow-web
```

ถ้ารันคำสั่งเหล่านี้ด้วย root ให้คืนเจ้าของไฟล์ด้วย `chown -R rentflow:rentflow /var/www/rentflow` ก่อน restart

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

checkout commit ที่เคยผ่านการตรวจ build ใหม่ และ restart ทั้งสอง service การย้อนโค้ดไม่ย้อน schema ของฐาน หากต้องย้อน schema หรือกุญแจ ให้หยุดการบันทึกรายการและวางแผนกู้ข้อมูลตาม [คู่มืออัปเกรด](#กุญแจเข้ารหัสและการอัปเกรด) ก่อนเปิดใช้งานอีกครั้ง
