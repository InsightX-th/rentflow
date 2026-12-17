/** Everything in the user guide that is a list. The running text is in components/guide/chapter. */

export interface GuideSection { id: string; label: string; icon: string }

/** In reading order. Each id is an anchor, so links such as /guide#quote keep working. */
export const GUIDE_SECTIONS: GuideSection[] = [
  { id: "who", label: "อ่านส่วนไหนก่อน", icon: "solar:users-group-rounded-linear" },
  { id: "login", label: "เข้าสู่ระบบ", icon: "solar:login-3-linear" },
  { id: "screen", label: "รู้จักหน้าจอ", icon: "solar:monitor-linear" },
  { id: "setup", label: "ตั้งค่าครั้งแรก", icon: "solar:settings-linear" },
  { id: "products", label: "เพิ่มอุปกรณ์", icon: "solar:box-linear" },
  { id: "project", label: "ลูกค้าและโปรเจกต์", icon: "solar:folder-linear" },
  { id: "quote", label: "ใบเสนอราคา", icon: "solar:document-text-linear" },
  { id: "deposit", label: "มัดจำและสัญญา", icon: "solar:card-recive-linear" },
  { id: "team", label: "ทีม รถ กำหนดการ", icon: "solar:delivery-linear" },
  { id: "checkout", label: "เบิกของออกงาน", icon: "solar:scanner-linear" },
  { id: "return", label: "รับคืนและตรวจ", icon: "solar:undo-left-linear" },
  { id: "close", label: "ปิดยอดและปิดงาน", icon: "solar:check-circle-linear" },
  { id: "daily", label: "งานประจำวัน", icon: "solar:calendar-mark-linear" },
  { id: "mobile", label: "ใช้บนมือถือ", icon: "solar:smartphone-linear" },
  { id: "help", label: "แก้ปัญหา", icon: "solar:question-circle-linear" },
];

/** One job from start to finish, in short. `id` is the section with the details. */
export const GUIDE_STAGES = [
  { id: "setup", label: "ตั้งค่า", icon: "solar:settings-linear", who: "เจ้าของระบบ", steps: ["ใส่ข้อมูลบริษัทและบัญชีรับเงิน", "เพิ่มคลังและตรวจตัวคูณราคาเช่า", "สร้างบัญชีให้ทีมและกำหนดสิทธิ์"] },
  { id: "products", label: "เพิ่มอุปกรณ์", icon: "solar:box-linear", who: "เจ้าหน้าที่คลัง", steps: ["ใส่ชื่อ ยี่ห้อ รุ่น และรูปปก", "ตั้งค่าเช่าต่อวันและจำนวนที่มี", "ลงทะเบียนรายชิ้นแล้วพิมพ์ฉลาก QR"] },
  { id: "project", label: "เปิดโปรเจกต์", icon: "solar:folder-linear", who: "ฝ่ายขาย", steps: ["เพิ่มลูกค้า", "สร้างโปรเจกต์และกำหนดช่วงวัน", "เลือกอุปกรณ์ที่ว่างในช่วงนั้น"] },
  { id: "quote", label: "เสนอราคา", icon: "solar:document-text-linear", who: "ฝ่ายขาย", steps: ["ตรวจฉบับร่าง ส่วนลด และค่าจัดส่ง", "ดาวน์โหลด PDF ส่งให้ลูกค้า", "ลูกค้าตกลงแล้วกด \"ยอมรับ\""] },
  { id: "checkout", label: "เบิกและรับคืน", icon: "solar:scanner-linear", who: "เจ้าหน้าที่คลัง", steps: ["สแกนของทุกชิ้นแล้วยืนยันเบิกออก", "จบงานแล้วสแกนรับคืน", "ตรวจสภาพและแจ้งซ่อมถ้าพบปัญหา"] },
  { id: "close", label: "ปิดยอด", icon: "solar:check-circle-linear", who: "ฝ่ายการเงิน", steps: ["ออกใบแจ้งหนี้งวดสุดท้าย", "บันทึกรับชำระและส่งใบเสร็จ", "ยอดค้างเป็น ฿0 แล้วปิดงาน"] },
];

/** What each role does with the default permissions, and the section to read first. */
export const GUIDE_ROLES = [
  { name: "เจ้าของ / ผู้ดูแลระบบ", work: "ทำได้ทุกส่วน และเป็นบทบาทเดียวที่เข้าหน้าตั้งค่าได้", start: "setup", icon: "solar:shield-user-linear" },
  { name: "ผู้จัดการโปรเจกต์", work: "โปรเจกต์ จอง ทีมงาน รถ คลัง ลูกค้า ดูการเงินและรายงานได้แต่แก้ไม่ได้", start: "project", icon: "solar:folder-linear" },
  { name: "ฝ่ายขาย", work: "ลูกค้า โปรเจกต์ จองอุปกรณ์ ใบเสนอราคา สัญญา", start: "project", icon: "solar:tag-price-linear" },
  { name: "เจ้าหน้าที่คลัง", work: "อุปกรณ์ สต็อก เบิก รับคืน รถ ซ่อม ตรวจสภาพ", start: "checkout", icon: "solar:box-linear" },
  { name: "ช่างเทคนิค", work: "ตรวจสภาพและซ่อม ดูสต็อกได้", start: "return", icon: "solar:wrench-linear" },
  { name: "ฝ่ายการเงิน", work: "ใบแจ้งหนี้ รับชำระ ค่าใช้จ่าย รายงาน", start: "deposit", icon: "solar:wallet-linear" },
  { name: "ทีมงาน", work: "ดูงานและตารางของตัวเอง ลงเวลาเข้าและออกงาน", start: "daily", icon: "solar:users-group-two-rounded-linear" },
];

/** Order matters: the browser remembers ticks by position in this list. */
export const GUIDE_SETUP_STEPS = [
  "ใส่ข้อมูลบริษัทและบัญชีรับเงิน",
  "เพิ่มคลังสินค้า",
  "ตรวจตัวคูณราคาเช่าหลายวัน",
  "สร้างบัญชีให้ทีม",
  "ตรวจสิทธิ์ของแต่ละบทบาท",
];

export const GUIDE_PROBLEMS = [
  { label: "เข้าสู่ระบบไม่ได้ ขึ้นว่าลองบ่อยเกินไป", content: "รอประมาณ 1 นาทีแล้วลองใหม่ ระบบรับการเข้าสู่ระบบได้ 10 ครั้งต่อนาที คนที่ใช้อินเทอร์เน็ตเดียวกัน เช่น Wi-Fi ออฟฟิศ นับรวมกัน คุณจึงอาจเจอข้อความนี้ทั้งที่เพิ่งลองครั้งแรก" },
  { label: "เข้าสู่ระบบไม่ได้ ขึ้นว่าอีเมลหรือรหัสผ่านไม่ถูกต้อง", content: "กดรูปตาเพื่อดูรหัสที่พิมพ์ และตรวจภาษาแป้นพิมพ์กับ Caps Lock ถ้ายังไม่ได้ให้เจ้าของระบบตั้งรหัสใหม่และตรวจว่าบัญชีเปิดใช้งานอยู่" },
  { label: "ไม่เห็นเมนูหรือปุ่ม", content: "บทบาทของคุณไม่มีสิทธิ์ส่วนนั้น เจ้าของระบบปรับได้ที่ ตั้งค่าและสิทธิ์ > บทบาทและสิทธิ์" },
  { label: "บันทึกอุปกรณ์ใหม่ไม่ได้", content: "ตรวจช่องที่มีดอกจันแดง รูปปก และรหัส SKU ที่ต้องไม่ซ้ำ" },
  { label: "ลงทะเบียนรายชิ้นไม่ได้", content: "ลงทะเบียนครบจำนวนของรุ่นแล้ว ให้เพิ่มยอดที่ สต็อกและคลังสินค้า > บันทึกการเคลื่อนไหว ก่อน" },
  { label: "จองอุปกรณ์ไม่ได้", content: "ของไม่พอในช่วงนั้น ช่วงจองอยู่นอกวันของโปรเจกต์ หรือโปรเจกต์ปิดแล้ว" },
  { label: 'แก้ใบเสนอราคาไม่ได้', content: 'ใบที่ส่งแล้วแก้ไม่ได้ ให้กด "ปฏิเสธ" ใบเดิม แล้วสร้างใบใหม่จากแท็บการเงินของโปรเจกต์ ถ้าลูกค้ายอมรับหลายใบในงานเดียว ระบบจะรวมยอดทุกใบ' },
  { label: 'ปุ่มออกใบแจ้งหนี้เป็นสีจาง', content: 'ยังไม่มีใบเสนอราคาที่ลูกค้ายอมรับ เปิดใบเสนอราคาแล้วกด "ยอมรับ" ก่อน' },
  { label: "สแกนแล้วขึ้นว่าไม่พบรหัส", content: "เครื่องนั้นยังไม่ได้ลงทะเบียน หรือฉลากเก่า ลองพิมพ์หมายเลขประจำเครื่องแทน" },
  { label: "เบิกไม่ได้", content: "เลือกคลังให้ตรงกับที่เก็บจริง และตรวจว่าเครื่องไม่ได้อยู่ระหว่างซ่อมหรือเลยวันคืนของการจองไปแล้ว" },
  { label: "กล้องไม่ขึ้น", content: "อนุญาตให้เว็บใช้กล้องในการตั้งค่าเบราว์เซอร์ หรือพิมพ์รหัสแล้วกด Enter" },
  { label: "มอบหมายทีมงานไม่ได้", content: "คนนั้นมีงานทับช่วงเวลาเดียวกัน เปลี่ยนคนหรือเปลี่ยนเวลา" },
];
