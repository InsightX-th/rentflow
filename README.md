# RentFlow

ระบบบริหารงานเช่าเครื่องเสียง แสง และอุปกรณ์จัดงานสำหรับทีมขาย ทีมคลัง ทีมหน้างาน และฝ่ายการเงิน ทุกทีมทำงานบนโปรเจกต์เดียวกัน ตั้งแต่เช็กอุปกรณ์ว่าง ออกใบเสนอราคา จัดของขึ้นรถ ไปจนถึงรับคืนและปิดยอด

## ความสามารถหลัก

- **วางแผนงาน** ดูปฏิทินงานและจำนวนอุปกรณ์ว่างตามช่วงวัน จัดทีม รถขนส่ง และรายการที่ต้องเช่าเพิ่ม
- **จัดการคลัง** ติดตามอุปกรณ์รายชิ้นและรายคลัง สแกน QR หรือ RFID เพื่อเบิกและรับคืน บันทึกผลตรวจสภาพและงานซ่อม
- **ขายและรับเงิน** คิดราคาเช่าหลายวัน ออกใบเสนอราคา สัญญา ใบแจ้งหนี้ และใบเสร็จ PDF รองรับการแบ่งจ่ายและบันทึกต้นทุน
- **ติดตามงาน** ดูแดชบอร์ด รายงาน และประวัติกิจกรรม ตั้งค่าอีเมลแจ้งเตือนและผู้ช่วย AI ได้ตามต้องการ
- **กำหนดสิทธิ์** เจ้าของระบบกำหนดสิทธิ์อ่านและเขียนของแต่ละบทบาทได้จากหน้าตั้งค่า
- **เชื่อมต่อ AI ภายนอก** เป็น MCP server ให้ Claude Code หรือ Codex อ่านและแก้ข้อมูลได้ตามสิทธิ์ของคนที่อนุญาต: `claude mcp add --transport http rentflow https://<โดเมน>/mcp` หรือ `codex mcp add rentflow --url https://<โดเมน>/mcp` แล้วล็อกอินกดอนุญาตบนหน้าเว็บ ดู [API](docs/api.md#mcp-และ-oauth-ไม่มี-api-นำหน้า)

## เทคโนโลยีและโครงสร้าง

| ส่วน | เทคโนโลยี | หน้าที่ |
| --- | --- | --- |
| [apps/web](apps/web) | Nuxt 4 แบบ SSR, Vue 3, Nuxt UI, Tailwind CSS | หน้าจอภาษาไทยและอังกฤษ เซสชัน และตัวกลางเรียก API |
| [apps/api](apps/api) | NestJS 11, Prisma 6, PostgreSQL | ตรวจสิทธิ์ บันทึกธุรกรรม สร้าง PDF และส่งแจ้งเตือน |
| [packages/shared](packages/shared) | TypeScript | บทบาท สถานะงาน สูตรราคา ภาษี และนิยามรายงาน |
| [docs](docs) | Markdown | คู่มือนักพัฒนาและผู้ดูแลระบบ |
| [.claude/agents](.claude/agents) | Claude Code | แนวทางทำงานสำหรับ Web, API, Shared, การรีวิว และการเผยแพร่ กติกากลางอยู่ที่ [CLAUDE.md](.claude/CLAUDE.md) |

```text
เบราว์เซอร์ → Nuxt SSR → NestJS /api → PostgreSQL
                            ├─ chromium-headless-shell (Playwright) สำหรับ PDF
                            ├─ Turnstile สำหรับการเข้าสู่ระบบ
                            └─ Resend และผู้ให้บริการ AI เมื่อตั้งค่าไว้
```

หน้าเว็บเรียก `/api/auth/*` และ `/api/proxy/*` ผ่าน Nuxt ส่วน NestJS เป็นผู้ตรวจเซสชัน สิทธิ์ และกฎของรายการทุกครั้งที่รับคำขอ ดู [สถาปัตยกรรม](docs/architecture.md)

## เริ่มต้นบนเครื่องใหม่

ใช้ Node.js ตั้งแต่ 22.12 ขึ้นไป, pnpm 12.29.0 (สิทธิ์รัน build script ของ dependency อยู่ใน `allowBuilds` ของ `pnpm-workspace.yaml`) และ PostgreSQL ที่กำลังทำงานอยู่ ตัวสร้าง PDF ดาวน์โหลดมากับ `pnpm install` ส่วนชุดทดสอบผ่านเบราว์เซอร์ (e2e) ยังต้องมี Chrome หรือ Chromium บนเครื่อง ใช้คำสั่งต่อไปนี้จาก root ของ repository

### 1. ติดตั้งและตั้งค่า

```bash
pnpm install --frozen-lockfile
test -f .env || cp .env.example .env
```

สร้างฐานข้อมูลสำหรับพัฒนา เช่น `rentflow_dev` แล้วกรอก `DATABASE_URL`, `RENTFLOW_OWNER_EMAIL` และ `RENTFLOW_OWNER_PASSWORD` ใน `.env` ที่ root รหัสผ่านเริ่มต้นต้องยาว 12–72 ไบต์ ดู [ตัวอย่างและค่าที่ใช้แต่ละฝั่ง](docs/environment.md)

### 2. เตรียมฐานข้อมูล

```bash
pnpm db:generate
pnpm --filter @rentflow/api prisma:deploy
pnpm db:seed
```

คำสั่งสุดท้ายสร้างบัญชีเจ้าของและคลังหลัก `MAIN` หากยังไม่มี การรันซ้ำจะคงรหัสผ่านเดิมไว้ หากกำลังอัปเกรดระบบที่มีข้อมูลอยู่แล้ว ให้ใช้ [ขั้นตอนอัปเกรดและย้ายคีย์](docs/deployment.md#กุญแจเข้ารหัสและการอัปเกรด)

### 3. เปิดระบบ

```bash
pnpm dev
```

เปิด [หน้าเข้าสู่ระบบ](http://localhost:3000/login) ด้วยบัญชีที่ตั้งไว้ แล้วกรอกข้อมูลบริษัทและคลังในหน้าตั้งค่า ก่อนเริ่มออกเอกสารให้ลูกค้า

| บริการ | ค่าเริ่มต้น |
| --- | --- |
| Web | `http://localhost:3000` |
| API | `http://127.0.0.1:4300/api` |

ถ้าใช้ PostgreSQL ที่ติดตั้งเองให้เปิดบริการไว้ก่อน `pnpm db:start` เริ่มเฉพาะคลัสเตอร์ที่มีอยู่แล้วใน `.data/postgres` ที่พอร์ต 55432

## คำสั่งที่ใช้บ่อย

| คำสั่ง | ใช้เมื่อ |
| --- | --- |
| `pnpm dev:web` / `pnpm dev:api` | เปิดแต่ละส่วนแยกกัน |
| `pnpm lint` / `pnpm typecheck` | ตรวจรูปแบบโค้ดและชนิดข้อมูล |
| `pnpm test` | รัน unit test ของ Web, API และ Shared |
| `pnpm test:full` | ตรวจคุณภาพ build และรัน unit, integration, E2E ในสภาพแวดล้อมทดสอบ |
| `pnpm db:migrate` | สร้าง migration ในฐานพัฒนาหลังแก้ Prisma schema |
| `pnpm build:api` / `pnpm build:web` | สร้างแต่ละบริการเพื่อใช้งานจริง |

> **ก่อนรันชุดเต็ม** ระบบจะลบและสร้างฐาน `rentflow_workflow_test` ใหม่ ต้องใช้ PostgreSQL สำหรับทดสอบที่แยกไว้ ดู [วิธีตั้งค่าชุดทดสอบ](docs/testing.md)

## ขึ้นระบบจริง

Web, API และ PostgreSQL รันบนเซิร์ฟเวอร์เดียวกันด้วย systemd และเปิดเฉพาะ Nuxt ออกภายนอกผ่าน Cloudflare Tunnel ส่วน API ฟังบน `127.0.0.1` ดู [คู่มือเผยแพร่และตรวจหลังขึ้นระบบ](docs/deployment.md)

## เอกสารเพิ่มเติม

| เมื่ออยากรู้เรื่อง | เริ่มที่ |
| --- | --- |
| วิธีใช้งานระบบสำหรับผู้ใช้ พร้อมภาพหน้าจอ | [คู่มือเริ่มต้น](apps/web/app/components/guide/chapter) |
| กติกาการพัฒนาที่ต้องรู้ก่อนแก้โค้ด | [CLAUDE.md](.claude/CLAUDE.md) |
| เส้นทางข้อมูล ตาราง และวงจรงานเช่า | [Architecture](docs/architecture.md) |
| หน้าเว็บ เมนู และการเรียกข้อมูล | [Web](docs/web.md) |
| เส้นทาง API และกติกาธุรกรรม | [API](docs/api.md) |
| ตัวแปรแวดล้อมของแต่ละบริการ | [Environment](docs/environment.md) |
| ชุดทดสอบและจุดที่ต้องทดสอบเมื่อแก้งาน | [Testing](docs/testing.md) |
| บัญชี สิทธิ์ และข้อมูลลับ | [Security](docs/security.md) |
| การนำขึ้นระบบและย้อนรุ่น | [Deployment](docs/deployment.md) |
| การดูแลระบบและแก้ปัญหา | [Operations](docs/operations.md) |
