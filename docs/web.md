# เว็บ RentFlow

[กลับไป README](../README.md) · [API](api.md) · [ทดสอบหน้าเว็บ](testing.md)

## เริ่มแก้จากส่วนไหน

| งาน | ตำแหน่ง |
| --- | --- |
| หน้าจอหลัก | [pages](../apps/web/app/pages) และ [layouts](../apps/web/app/layouts) |
| เมนูและสิทธิ์ | [navigation.ts](../apps/web/app/config/navigation.ts), [auth.global.ts](../apps/web/app/middleware/auth.global.ts), [useCan.ts](../apps/web/app/composables/useCan.ts) |
| การเรียก API | [useApi.ts](../apps/web/app/composables/useApi.ts), [ชนิดผลลัพธ์](../apps/web/app/types/api.ts) และ [server](../apps/web/server) ซึ่งปัดคำขอจากเว็บอื่นด้วย [same-origin.ts](../apps/web/server/middleware/same-origin.ts) |
| ข้อความไทยและอังกฤษ | [dictionaries.ts](../apps/web/app/i18n/dictionaries.ts) และ [useI18n.ts](../apps/web/app/composables/useI18n.ts) |
| หน้าตาและฟอร์ม | [components](../apps/web/app/components), [main.css](../apps/web/app/assets/css/main.css) และ [app.config.ts](../apps/web/app/app.config.ts) |

## ข้อมูลและเซสชัน

เมื่อเปิดหน้าใหม่ Nuxt ตรวจผู้ใช้ก่อน render ถ้ายังไม่เข้าสู่ระบบจะพาไป `/login` พร้อมปลายทางเดิม ส่วนหน้าที่ผู้ใช้ไม่มีสิทธิ์ตามเมนูจะพาไป `/dashboard` ใช้ `can(resource, "write")` ตัดสินการแสดงปุ่มแก้ไข ฝั่ง API ตรวจสิทธิ์ซ้ำเมื่อรับคำขอ

- คำขอจากเบราว์เซอร์ใช้ `/api/auth/*` หรือ `/api/proxy/*` ให้ Nuxt จัดการคุกกี้และส่งต่อสถานะ HTTP
- หน้า SSR ต้องส่งต่อบริบทผู้ใช้ด้วย ระวังข้อมูลส่วนตัวไปอยู่ในแคชที่ใช้ร่วมกัน
- ใช้ [useDocument](../apps/web/app/composables/useDocument.ts) กับ [DocumentViewer](../apps/web/app/components/DocumentViewer.vue) เมื่อต้องเปิด PDF ผ่าน proxy ส่วน CSV ใช้ [csv.ts](../apps/web/app/utils/csv.ts)

## ของที่มีให้ใช้แล้ว

| ต้องการ | ใช้ |
| --- | --- |
| หัวหน้าเพจและกล่องตัวเลข | `PageHeader`, `PageKpis` (นิยามใน [kpis.ts](../apps/web/app/config/kpis.ts)), `KpiTiles` |
| ตารางที่เรียง ซ่อนคอลัมน์ และเป็นการ์ดบนมือถือ | `DataTable` |
| หน้ารายการพร้อมฟอร์มเพิ่ม แก้ ลบ | `OperationsTable` กับค่าใน [operations.ts](../apps/web/app/config/operations.ts) ใส่ `project-id` เพื่อใช้ในหน้าโปรเจกต์ |
| ช่องกรอก | `NumberInput`, `DateField`, `DateRangeFilter`, `SuggestInput` (เลือกค่าที่มีอยู่หรือพิมพ์ใหม่) |
| ราคาเช่าปกติกับโปรโมชัน | `PriceTag` แสดงราคาโปร ขีดฆ่าราคาปกติ และ `-xx%` (คำนวณด้วย `promoPercent`) |
| ฟอร์มสินค้า | หน้า `/catalog/new` และ `/catalog/edit/:id` ใช้ `EquipmentProductForm`: ข้อมูลสินค้าร่วมกันรวม slug (เติมจากยี่ห้อ+รุ่นจนกว่าจะพิมพ์เอง) แล้วการ์ด `EquipmentConditionCard` ต่อสภาพ (สภาพ % บังคับ, SKU, รูปปก, แกลเลอรี, ราคาปกติ/โปร, จำนวน) บันทึกทั้งชุดใน request เดียวผ่าน `api.saveProduct` (ได้ทั้งหมดหรือไม่ได้เลย) สภาพแรกเป็นแถวแม่ |
| รูปสินค้า | `PhotoBox` เลือกรูปก่อนบันทึกแล้วอัปโหลดทีหลัง, `equipmentCover` / `equipmentImageSrc` ใน [equipment-media.ts](../apps/web/app/utils/equipment-media.ts) |
| ตารางเวลา | `ScheduleView` กับ [useSchedule](../apps/web/app/composables/useSchedule.ts) มีแบบปฏิทิน ไทม์ไลน์ และรายวัน จำตัวเลือกแยกตามหน้า |
| กราฟในรายงาน | `ReportChart` |
| ป้ายสถานะ | `StatusBadge` ส่ง `kind` ให้ตรงประเภท |
| สถานะของหน้า | `EmptyState`, `ErrorState`, `ConfirmDialog` |
| เรียก API ตอนกดปุ่ม พร้อมข้อความผลลัพธ์ | [useAction](../apps/web/app/composables/useAction.ts) และ [apiError](../apps/web/app/utils/api-error.ts) |
| แท็บที่อยู่ใน URL | [useTabs](../apps/web/app/composables/useTabs.ts) |
| รูปแบบเงินและวันที่ | [useFormat](../apps/web/app/composables/useFormat.ts) |
| รหัส QR และบาร์โค้ด | [unit-code.ts](../apps/web/app/utils/unit-code.ts) และ `UnitLabel` ทั้งสองแบบใช้ค่าเดียวกัน |

แถบบนของทุกหน้าอยู่ใน [layouts/default.vue](../apps/web/app/layouts/default.vue) ประกอบด้วย `CompanyMenu`, `GlobalSearch`, `AlertsMenu`, `AssistantPanel` (ข้อเสนอแก้ข้อมูลของ AI แสดงด้วย `AssistantActionCard` ให้กดยืนยันหรือยกเลิก), `ThemeToggle` (ปุ่มไอคอนสลับสว่าง/มืด) และ `UserMenu` (มี “แอปที่เชื่อมต่อ” เปิด `ConnectedApps` ซึ่งแสดงคำสั่งเชื่อมต่อ Claude Code และ Codex พร้อมรายการแอปให้เพิกถอน)

หน้า `/connect` ([connect.vue](../apps/web/app/pages/connect.vue)) ใช้ layout `auth` เป็นหน้าที่แอป MCP พามาหลังลงทะเบียน ต้องล็อกอินก่อน (middleware พากลับมาด้วย `?redirect=`) ให้เลือก “อ่านอย่างเดียว” หรือ “อ่านและแก้ไข” แล้วพาเบราว์เซอร์ไปที่อยู่ของแอปพร้อม code

ปุ่มหนังสือบนแถบบนเปิดคู่มือผู้ใช้ที่ `/guide` เนื้อหาแต่ละบทอยู่ใน [components/guide/chapter](../apps/web/app/components/guide/chapter) ส่วนสารบัญ ขั้นตอน บทบาท และรายการแก้ปัญหาอยู่ใน [config/guide.ts](../apps/web/app/config/guide.ts) เพิ่มภาพด้วย `GuideFigure` (ไฟล์อยู่ใน `public/guide/img`) และลำดับหมายเลขในภาพด้วย `GuideSteps` แก้ภาพเดิมให้เปลี่ยนชื่อไฟล์ด้วย เพราะ Cloudflare เก็บแคชตามชื่อ หน้านี้ใส่ `public: true` ใน `definePageMeta` จึงเปิดได้โดยไม่ต้องเข้าสู่ระบบ ห้ามใส่ข้อมูลจริง เมื่อหน้าจอเปลี่ยนให้แก้คู่มือด้วย

## Theme

สีและขนาดตัวอักษรกำหนดใน [main.css](../apps/web/app/assets/css/main.css) ค่าเริ่มต้นของ Nuxt UI อยู่ใน [app.config.ts](../apps/web/app/app.config.ts)

- `--ui-primary` และสีหลักอื่นใช้เป็นพื้น ส่วน `--ink-*` คือเฉดสำหรับตัวอักษร แยกค่าสว่างและมืด class อย่าง `text-primary` ใช้ `--ink-*` ให้แล้ว
- `--panel` คือพื้นการ์ด ใช้ผ่าน class `panel` ส่วน `--ui-bg-elevated` เป็นพื้นของปุ่มแบบ soft ทั้งสองค่าต้องต่างกัน ปุ่มจึงไม่จมหาย
- ความกว้างหน้าสูงสุดมาจาก `--ui-container` ตอนนี้ 90rem
- ฟอนต์ K2D วาดภาษาไทยเล็กกว่าฟอนต์ทั่วไป `text-xs` จึงเป็น 13px และ `text-sm` เป็น 15px

## จุดที่ควรตรวจเมื่อเปลี่ยนหน้า

- **ปฏิทิน** ใช้ [booking-calendar.ts](../apps/web/app/utils/booking-calendar.ts) สำหรับวันไทย ทดสอบช่วงก่อนและหลังเที่ยงคืนรวมถึงเดือนใหม่
- **การรับเงิน** ใช้ [payment.ts](../apps/web/app/utils/payment.ts) คำนวณเป็นสตางค์และเติมวันที่ในฟอร์ม หน้าใบแจ้งหนี้เก็บรหัสคำขอที่รอยืนยันใน `sessionStorage` แยกตามผู้ใช้และใบแจ้งหนี้
- **เบิกคืน** ดู [scan-session.ts](../apps/web/app/utils/scan-session.ts) และตรวจการสแกนซ้ำ ผิดคลัง และรายการที่ไม่ได้จอง
- **งานใหม่** เพิ่มหน้าพร้อมสถานะกำลังโหลด ไม่มีข้อมูล และข้อผิดพลาด ตรวจทั้งเมนูและการเข้าด้วย URL โดยตรงบนมือถือและเดสก์ท็อป

เปิดเว็บด้วย `pnpm dev:web` โดยมี API พร้อมใช้งาน ตรวจด้วย `pnpm --filter @rentflow/web typecheck` และ `pnpm --filter @rentflow/web test`
