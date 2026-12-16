import type { Browser, ElementHandle } from "puppeteer-core";
import { afterAll, beforeAll, expect, test } from "vitest";
import { day, launch, Screen } from "./browser";
import { startHarness, type Harness } from "./harness";

let app: Harness;
let browser: Browser;
let ui: Screen;
let key: string;
const id = (kind: string) => `${kind}-${key}`;

beforeAll(async () => {
  app = await startHarness({ web: true });
  key = app.key.slice(0, 6);
  await app.db.companyProfile.deleteMany();
  await app.db.warehouse.create({ data: { code: id("W"), name: id("คลัง") } });
  browser = await launch();
  ui = await Screen.open(browser, app, "OWNER");
});
afterAll(async () => {
  await browser?.close();
  await app?.stop();
});

const pdf = async (path: string) => {
  const response = await app.request(`/api/proxy/${path}`, "OWNER");
  expect(response.status, path).toBe(200);
  expect(Buffer.from(await response.arrayBuffer()).subarray(0, 5).toString(), path).toBe("%PDF-");
};

test("sign-in explains what is missing and refuses a wrong password", async () => {
  const guest = await Screen.open(browser, app);
  await guest.go("/projects");
  await guest.until(() => location.pathname === "/login", "redirect to sign-in");
  await guest.press("เข้าสู่ระบบ");
  await guest.sees("กรุณากรอกอีเมล");
  await guest.sees("กรุณากรอกรหัสผ่าน");
  await guest.fill("อีเมล", app.credentials("OWNER").email);
  await guest.fill("รหัสผ่าน", "wrong-password-1");
  await guest.press("เข้าสู่ระบบ");
  await guest.sees("อีเมลหรือรหัสผ่านไม่ถูกต้อง");
  await guest.page.close();
});

test("customers: create, reject bad words, edit, delete", async () => {
  await ui.go("/customers");
  await ui.press("เพิ่มลูกค้า");
  await ui.press("บันทึก");
  await ui.sees("กรุณากรอกชื่อ");
  await ui.fill("ชื่อลูกค้า", "ไอ้บ้า");
  await ui.press("บันทึก");
  await ui.sees("มีคำที่ไม่เหมาะสม");
  await ui.fill("ชื่อลูกค้า", id("ลูกค้า"));
  await ui.fill("ประเภท", "บุคคล");
  await ui.fill("โทรศัพท์", "081-000-0000");
  await ui.fill("หมายเหตุ", "ลูกค้าประจำ");
  await ui.save();
  const customer = await app.db.customer.findFirstOrThrow({ where: { name: id("ลูกค้า") } });
  expect(customer).toMatchObject({ type: "PERSON", phone: "081-000-0000", notes: "ลูกค้าประจำ" });

  await ui.go(`/customers?q=${encodeURIComponent(id("ลูกค้า"))}`);
  await ui.press("แก้ไข");
  await ui.fill("อีเมล", "customer@example.test");
  await ui.save();
  expect((await app.db.customer.findUniqueOrThrow({ where: { id: customer.id } })).email).toBe("customer@example.test");

  const temporary = await app.db.customer.create({ data: { name: id("ลบทิ้ง") } });
  await ui.go(`/customers?q=${encodeURIComponent(id("ลบทิ้ง"))}`);
  await ui.press("ลบ");
  await ui.save("ลบ");
  expect(await app.db.customer.findUnique({ where: { id: temporary.id } })).toBeNull();
});

test("catalog: category, equipment, unit with generated code, labels", async () => {
  await ui.go("/catalog/collections");
  await ui.press("เพิ่มหมวด");
  await ui.fill("ชื่อหมวด", id("หมวด"));
  await ui.fill("รหัสหมวด", `cat-${key}`);
  await ui.save("บันทึกหมวด");
  expect(await app.db.category.count({ where: { slug: `cat-${key}` } })).toBe(1);

  await ui.go("/catalog");
  await ui.press("เพิ่มอุปกรณ์");
  await ui.fill("รหัส SKU", id("SKU"));
  await ui.fill("ชื่ออุปกรณ์", id("ไมค์"));
  await ui.fill("ยี่ห้อ", "Shure");
  await ui.fill("รุ่น", "SM58");
  await ui.fill("หมวดหมู่", "microphone");
  await ui.fill("จำนวนทั้งหมด", "5");
  await ui.fill("ค่าเช่า/วัน", "500");
  await ui.save();
  const item = await app.db.equipment.findUniqueOrThrow({ where: { sku: id("SKU") } });
  expect(item).toMatchObject({ totalQty: 5, availableQty: 5 });

  await ui.go("/scanner");
  await ui.press("ลงทะเบียนอุปกรณ์รายชิ้น");
  await ui.fill("รุ่นอุปกรณ์", id("SKU"));
  await ui.fill("คลัง", id("คลัง"));
  await ui.fill("หมายเลขประจำเครื่อง", id("SN"));
  await ui.save("ลงทะเบียน");
  const unit = await app.db.equipmentUnit.findUniqueOrThrow({ where: { serialNumber: id("SN") } });
  expect(unit.qrCode).toBe(`RF-SKU-${key}-W-${key}01`.toUpperCase());

  // The printed code finds exactly that unit again.
  await ui.go("/scanner");
  await ui.fill("รหัส QR บาร์โค้ด หรือหมายเลขประจำเครื่อง", unit.qrCode ?? "");
  await ui.press("ค้นหารหัส");
  await ui.sees(id("SN"));

  await app.db.equipmentUnit.create({ data: { serialNumber: id("เครื่อง"), equipmentId: item.id, warehouseId: unit.warehouseId } });
  await ui.go(`/scanner/labels?equipment=${item.id}`);
  await ui.press("สร้างรหัสให้ทุกชิ้นของรุ่นนี้");
  await ui.sees("สร้างรหัสแล้ว 1 ชิ้น");
  await ui.sees("พิมพ์ 2 ดวง");
  expect(await ui.page.$$eval(".unit-label", (labels) => labels.map((label) => label.querySelectorAll("svg").length))).toEqual([2, 2]);

  await ui.go(`/catalog/${item.id}`);
  await ui.press("ดูฉลาก");
  await ui.sees(unit.qrCode ?? "");
});

test("inventory: stock can be received", async () => {
  await ui.go("/inventory");
  await ui.press("บันทึกการเคลื่อนไหว");
  await ui.fill("ชื่ออุปกรณ์", id("ไมค์"));
  await ui.fill("คลังสินค้า", id("คลัง"));
  await ui.fill("จำนวน", "3");
  await ui.save();
  expect((await app.db.equipment.findUniqueOrThrow({ where: { sku: id("SKU") } })).totalQty).toBe(8);
});

test("projects: required fields, create with the calendar, edit", async () => {
  await ui.go("/projects/new");
  await ui.press("สร้าง");
  await ui.sees("กรุณาเลือกวันเริ่ม");
  await ui.fill("รหัสโปรเจกต์", id("PRJ"));
  await ui.fill("ชื่อโปรเจกต์", id("งาน"));
  await ui.fill("ลูกค้า", id("ลูกค้า"));
  await ui.fill("วันเริ่ม", day(2));
  await ui.fill("วันสิ้นสุด", day(6));
  await ui.fill("สถานที่", "ฮอลล์ทดสอบ");
  await ui.fill("สถานะ", "ยืนยันแล้ว");
  await ui.press("สร้าง");
  await ui.until(() => location.pathname !== "/projects/new", "leaving the new project form");
  const project = await app.db.project.findUniqueOrThrow({ where: { code: id("PRJ") } });
  expect(project).toMatchObject({ venue: "ฮอลล์ทดสอบ", status: "CONFIRMED" });
  expect(project.startDate.toISOString().slice(0, 10)).toBe(day(2));

  await ui.go(`/projects/${project.id}`);
  await ui.press("แก้ไข");
  await ui.fill("จังหวัด", "ชลบุรี");
  await ui.save();
  expect((await app.db.project.findUniqueOrThrow({ where: { id: project.id } })).province).toBe("ชลบุรี");

  for (const view of ["บอร์ด", "ปฏิทิน", "รายการ"]) {
    await ui.go("/projects");
    await ui.press(view);
    await ui.sees(view === "ปฏิทิน" ? "เดือนนี้" : id("งาน"));
  }
});

test("rentals: book, check out, return", async () => {
  await ui.go("/rentals");
  await ui.press("จองอุปกรณ์");
  await ui.fill("โปรเจกต์", id("งาน"));
  await ui.fill("อุปกรณ์", id("ไมค์"));
  await ui.fill("จำนวน", "4");
  await ui.fill("วันเริ่ม", day(3));
  await ui.fill("วันสิ้นสุด", day(5));
  await ui.save("สร้าง");
  const booking = await app.db.reservation.findFirstOrThrow({ where: { project: { code: id("PRJ") } } });
  expect(booking).toMatchObject({ qty: 4, status: "RESERVED" });

  await ui.go("/timeline");
  await ui.page.type("main input", id("ไมค์"));
  await ui.sees("ว่าง 4");

  // The board must not claim the equipment left before it was checked out.
  await ui.go("/warehouse");
  await ui.press(`เปลี่ยนขั้นตอน ${id("งาน")}`);
  await ui.press("เบิกออก");
  await ui.sees("ต้องเบิกอุปกรณ์ออกให้ครบก่อน");
  await ui.press(`เปลี่ยนขั้นตอน ${id("งาน")}`);
  await ui.press("แพ็กแล้ว");
  await expect.poll(async () => (await app.db.project.findUniqueOrThrow({ where: { code: id("PRJ") } })).warehouseStage).toBe("PACKED");

  await ui.go(`/rentals/${booking.id}`);
  await ui.press("เบิกใช้");
  await ui.fill("คลัง", id("คลัง"));
  await ui.save("เบิกใช้");
  await expect.poll(async () => (await app.db.reservation.findUniqueOrThrow({ where: { id: booking.id } })).status).toBe("OUT");
  expect((await app.db.equipment.findUniqueOrThrow({ where: { sku: id("SKU") } })).availableQty).toBe(4);
  await pdf(`projects/${booking.projectId}/checklist/pdf`);

  await ui.go(`/rentals/${booking.id}`);
  await ui.press("คืนอุปกรณ์");
  await ui.save("คืนอุปกรณ์");
  await expect.poll(async () => (await app.db.reservation.findUniqueOrThrow({ where: { id: booking.id } })).status).toBe("RETURNED");
  expect((await app.db.equipment.findUniqueOrThrow({ where: { sku: id("SKU") } })).availableQty).toBe(8);
});

test("kits: create a package and book it", async () => {
  await ui.go("/catalog/collections");
  await ui.press("เพิ่มแพ็กเกจ");
  await ui.fill("ชื่อแพ็กเกจ", id("ชุด"));
  await ui.fill("รุ่นอุปกรณ์", id("SKU"));
  await ui.fill("จำนวน", "2");
  await ui.save("บันทึกแพ็กเกจ");
  await ui.go("/rentals/kits");
  await ui.fill("แพ็กเกจ", id("ชุด"));
  await ui.fill("โปรเจกต์", id("งาน"));
  await ui.fill("เริ่มใช้งาน", day(3));
  await ui.fill("คืนอุปกรณ์", day(4));
  await ui.press("จองอุปกรณ์ทั้งชุด");
  await ui.sees("จองอุปกรณ์ในแพ็กเกจแล้ว 1 รายการ");
});

test("quotations: priced like the PDF, sent and accepted", async () => {
  await ui.go("/quotations");
  await ui.press("สร้างใบเสนอราคา");
  await ui.fill("เลขที่ใบเสนอราคา", id("QT"));
  await ui.fill("ชื่อ/หัวข้อใบเสนอราคา", "เช่าเครื่องเสียง");
  await ui.fill("ลูกค้า", id("ลูกค้า"));
  await ui.fill("โปรเจกต์", id("งาน"));
  await ui.fill("ใช้ได้ถึงวันที่", day(10));
  await ui.fill("การจัดส่ง", "ขนส่งโดยบริษัท");
  await ui.press("เพิ่มรายการ");
  await ui.page.type('[role=dialog] input[aria-label="รายละเอียด"],[role=dialog] fieldset input', "ลำโพง");
  await ui.fill("จำนวน", "2");
  await ui.fill("ราคาต่อหน่วย", "4000");
  await ui.fill("ส่วนลด %", "12.5");
  await ui.fill("ส่วนลดเพิ่มเติม (บาท)", "700");
  await ui.fill("มัดจำประกัน (%)", "5");
  await ui.sees("฿6,615");
  await ui.save();
  const quotation = await app.db.quotation.findUniqueOrThrow({ where: { number: id("QT") } });
  expect(Number(quotation.total)).toBe(6300);
  await pdf(`rentals/quotations/${quotation.id}/pdf`);

  for (const [button, status] of [["ส่ง", "SENT"], ["ยอมรับ", "ACCEPTED"]] as const) {
    await ui.go("/quotations");
    await ui.press(id("QT"));
    await ui.press(button);
    await expect.poll(async () => (await app.db.quotation.findUniqueOrThrow({ where: { id: quotation.id } })).status).toBe(status);
  }
});

test("contracts: create and print", async () => {
  await ui.go("/contracts");
  await ui.press("สร้างสัญญา");
  await ui.fill("เลขที่สัญญา", id("CT"));
  await ui.fill("ชื่อสัญญา", "สัญญาเช่าเครื่องเสียง");
  await ui.fill("โปรเจกต์", id("งาน"));
  await ui.fill("ยอดรวม", "6300");
  await ui.fill("เงินประกัน", "1000");
  await ui.fill("วันเริ่มสัญญา", day(2));
  await ui.fill("วันสิ้นสุดสัญญา", day(6));
  await ui.save();
  const contract = await app.db.contract.findUniqueOrThrow({ where: { number: id("CT") } });
  expect(Number(contract.securityDeposit)).toBe(1000);
  await pdf(`rentals/contracts/${contract.id}/pdf`);
});

test("quotations: edit a draft, then reject it; download from the button", async () => {
  const customer = await app.db.customer.findFirstOrThrow({ where: { name: id("ลูกค้า") } });
  const draft = await app.db.quotation.create({ data: {
    number: id("QX"), title: "แก้ไขได้", customerId: customer.id, total: 100, items: [{ description: "ลำโพง", quantity: 1, unitPrice: 100 }],
  } });
  const now = () => app.db.quotation.findUniqueOrThrow({ where: { id: draft.id } });
  await ui.go("/quotations");
  await ui.press(id("QX"));
  await ui.press("แก้ไข");
  await ui.fill("ค่าจัดส่ง (บาท)", "50");
  await ui.save();
  expect(Number((await now()).total)).toBe(150);
  for (const [button, status] of [["ส่ง", "SENT"], ["ปฏิเสธ", "REJECTED"]] as const) {
    await ui.go("/quotations");
    await ui.press(id("QX"));
    await ui.press(button);
    await expect.poll(async () => (await now()).status).toBe(status);
  }
  await ui.go("/documents");
  await ui.page.evaluate(() => {
    // Records the link the button opens instead of saving a file.
    HTMLAnchorElement.prototype.click = function (this: HTMLAnchorElement) { document.body.dataset.link = this.getAttribute("href") ?? ""; };
  });
  await ui.press("ดาวน์โหลด PDF");
  const link = await ui.page.evaluate(() => document.body.dataset.link ?? "");
  expect(link).toMatch(/^\/api\/proxy\/rentals\/quotations\/.+\/pdf$/);
  await pdf(link.replace("/api/proxy/", ""));
});

test("contracts: activate and record the customer's acceptance", async () => {
  const now = () => app.db.contract.findUniqueOrThrow({ where: { number: id("CT") } });
  await ui.go("/contracts");
  await ui.press(id("CT"));
  await ui.press("เปิดใช้งาน");
  await expect.poll(async () => (await now()).status).toBe("ACTIVE");
  await ui.go("/contracts");
  await ui.press(id("CT"));
  await ui.fill("ชื่อผู้ยอมรับสัญญา", "คุณทดสอบ");
  await ui.press("บันทึกการยอมรับที่ได้รับ");
  await expect.poll(async () => (await now()).acceptedBy).toBe("คุณทดสอบ");
});

test("loadout: check out a booking; rentals: cancel another", async () => {
  const project = await app.db.project.findUniqueOrThrow({ where: { code: id("PRJ") } });
  const kitBooking = await app.db.reservation.findFirstOrThrow({ where: { projectId: project.id, status: "RESERVED" } });
  const now = async () => (await app.db.reservation.findUniqueOrThrow({ where: { id: kitBooking.id } })).status;
  await ui.go("/scanner/loadout");
  const row = await ui.page.evaluateHandle((name) => [...document.querySelectorAll("tr")].find((el) => el.textContent?.includes(name))?.querySelector("button") ?? null, id("ไมค์"));
  await (row.asElement() as ElementHandle<HTMLElement>).click();
  await ui.sees("เบิกใช้");
  await ui.fill("คลัง", id("คลัง"));
  await ui.save("เบิกใช้");
  await expect.poll(now).toBe("OUT");
  await app.call(`rentals/${kitBooking.id}/return`, "OWNER", "POST", {});

  const extra = await app.db.reservation.create({ data: { projectId: project.id, equipmentId: kitBooking.equipmentId, qty: 1, startDate: project.startDate, endDate: project.endDate } });
  await ui.go(`/rentals/${extra.id}`);
  await ui.press("ยกเลิกการจอง");
  await ui.save("ยกเลิกการจอง");
  await expect.poll(async () => (await app.db.reservation.findUniqueOrThrow({ where: { id: extra.id } })).status).toBe("CANCELLED");
});

test("scanner: check out and return exactly what was scanned", async () => {
  const project = await app.db.project.findUniqueOrThrow({ where: { code: id("PRJ") } });
  const equipment = await app.db.equipment.findUniqueOrThrow({ where: { sku: id("SKU") }, include: { units: { orderBy: { createdAt: "asc" } } } });
  const [first, second] = equipment.units;
  await app.db.reservation.create({ data: { projectId: project.id, equipmentId: equipment.id, qty: 3, startDate: project.startDate, endDate: project.endDate } });
  const state = async () => (await app.db.reservation.findMany({ where: { projectId: project.id, qty: { lt: 4 }, status: { in: ["RESERVED", "OUT"] } } })).map((row) => `${row.status}:${row.qty}`).sort();
  const scan = async (code: string) => {
    await ui.page.focus("main form input");
    await ui.page.keyboard.type(code);
    await ui.page.keyboard.press("Enter");
  };

  await ui.go(`/scanner?mode=out&project=${project.id}`);
  await ui.fill("เบิกจากคลัง", id("คลัง"));
  await scan("NOT-A-CODE");
  await ui.sees("ไม่พบรหัสนี้ในระบบ");
  // A hand scanner types both codes faster than the server answers the first one.
  await scan(first.qrCode ?? "");
  await scan(first.qrCode ?? "");
  await ui.sees("สแกนชิ้นนี้ไปแล้ว");
  await scan(second.serialNumber);
  await ui.sees("2 / 3 ชิ้น");
  await ui.press("ยืนยันเบิกออก 2 ชิ้น");
  await ui.sees("เบิกออกแล้ว 2 ชิ้น");
  expect(await state()).toEqual(["OUT:2", "RESERVED:1"]);
  expect((await app.db.equipmentUnit.findMany({ where: { id: { in: [first.id, second.id] } } })).map((unit) => unit.status)).toEqual(["OUT", "OUT"]);

  await ui.go(`/scanner?mode=in&project=${project.id}`);
  await ui.sees(`ยังไม่สแกน:`);
  await scan(second.qrCode ?? "");
  await ui.sees("1 / 2 ชิ้น");
  await ui.press("ยืนยันรับคืน 1 ชิ้น");
  await ui.sees("รับคืนแล้ว 1 ชิ้น");
  expect(await state()).toEqual(["OUT:1", "RESERVED:1"]);
  await ui.go(`/scanner?mode=in&project=${project.id}`);
  await scan(second.qrCode ?? "");
  await ui.sees("ชิ้นนี้ไม่ได้เบิกไปกับงานนี้");
  await scan(first.qrCode ?? "");
  await ui.press("ยืนยันรับคืน 1 ชิ้น");
  await ui.sees("รับคืนแล้ว 1 ชิ้น");

  // Pieces without a serial number are counted by hand.
  await ui.go(`/scanner?mode=out&project=${project.id}`);
  await ui.fill("เบิกจากคลัง", id("คลัง"));
  await ui.press(`เพิ่มจำนวน ${id("ไมค์")}`);
  await ui.press("ยืนยันเบิกออก 1 ชิ้น");
  await ui.sees("เบิกออกแล้ว 1 ชิ้น");
  await ui.go(`/scanner?mode=in&project=${project.id}`);
  await ui.press(`เพิ่มจำนวน ${id("ไมค์")}`);
  await ui.press("ยืนยันรับคืน 1 ชิ้น");
  await ui.sees("รับคืนแล้ว 1 ชิ้น");
  expect(await state()).toEqual([]);
  expect((await app.db.equipment.findUniqueOrThrow({ where: { id: equipment.id } })).availableQty).toBe(equipment.totalQty);
});

test("the camera reads a printed label, with and without a native detector", async () => {
  const unit = await app.db.equipmentUnit.findUniqueOrThrow({ where: { serialNumber: id("SN") } });
  for (const native of [true, false]) {
    const phone = await Screen.open(browser, app, "OWNER");
    // The "camera" films the label this app prints.
    await phone.page.evaluateOnNewDocument((keepNative) => {
      if (!keepNative) Reflect.deleteProperty(globalThis, "BarcodeDetector");
      navigator.mediaDevices.getUserMedia = async () => {
        const html = await (await fetch(`/scanner/labels?unit=${sessionStorage.getItem("unit")}`)).text();
        const svg = new DOMParser().parseFromString(html, "text/html").querySelector(".unit-label svg")?.outerHTML ?? "";
        const image = new Image();
        image.src = `data:image/svg+xml;utf8,${encodeURIComponent(svg.replace("<svg ", '<svg width="300" height="300" '))}`;
        await image.decode();
        const canvas = document.createElement("canvas");
        [canvas.width, canvas.height] = [640, 480];
        const context = canvas.getContext("2d");
        setInterval(() => { if (context) { context.fillStyle = "white"; context.fillRect(0, 0, 640, 480); context.drawImage(image, 170, 90, 300, 300); } }, 50);
        return canvas.captureStream(20);
      };
    }, native);
    await phone.go("/scanner");
    await phone.page.evaluate((unitId) => sessionStorage.setItem("unit", unitId), unit.id);
    await phone.press("เปิดกล้อง");
    await phone.sees(unit.serialNumber);
    expect(await phone.page.$eval("main form input", (input) => (input as HTMLInputElement).value)).toBe(unit.qrCode);
    expect(phone.problems).toEqual([]);
    await phone.page.close();
  }
});

test("RFID: link a tag, then read it at the gate", async () => {
  await ui.go("/scanner");
  await ui.fill("รหัส QR บาร์โค้ด หรือหมายเลขประจำเครื่อง", id("SN"));
  await ui.press("ค้นหารหัส");
  await ui.press("ตั้งรหัสอุปกรณ์");
  await ui.fill("RFID", id("TAG"));
  await ui.press("บันทึก");
  await ui.sees("บันทึกรหัสอุปกรณ์แล้ว");
  await ui.go("/rfid");
  await ui.fill("รหัสแท็ก RFID", id("TAG"));
  await ui.page.keyboard.press("Enter");
  await ui.sees("พบ 1 ชิ้น");
});

test("invoices: create, send, take a payment, print both", async () => {
  await ui.go("/invoices");
  await ui.press("สร้างใบแจ้งหนี้");
  await ui.fill("เลขที่ใบแจ้งหนี้", id("INV"));
  await ui.fill("ลูกค้า", id("ลูกค้า"));
  await ui.fill("โปรเจกต์", id("งาน"));
  await ui.fill("ยอดก่อนภาษี", "1000");
  await ui.fill("ภาษี", "70");
  await ui.fill("กำหนดชำระ", day(9));
  await ui.save("สร้าง");
  const invoice = await app.db.invoice.findUniqueOrThrow({ where: { number: id("INV") } });
  expect(Number(invoice.total)).toBe(1070);

  await ui.go(`/invoices/${invoice.id}`);
  await ui.press("ส่งแล้ว");
  await expect.poll(async () => (await app.db.invoice.findUniqueOrThrow({ where: { id: invoice.id } })).status).toBe("SENT");
  await ui.go(`/invoices/${invoice.id}`);
  await ui.press("บันทึกรับชำระ");
  await ui.fill("จำนวนเงิน", "1070");
  await ui.save("บันทึก");
  const paid = await app.db.invoice.findUniqueOrThrow({ where: { id: invoice.id }, include: { payments: true } });
  expect(paid.status).toBe("PAID");
  await pdf(`invoices/${invoice.id}/pdf`);
  await pdf(`invoices/payments/${paid.payments[0].id}/pdf`);
  await ui.go("/invoices/payments");
  await ui.sees(id("INV"));
});

test("operations: every form saves", async () => {
  const forms: { path: string; open: string; fields: [string, string][]; count: () => Promise<number> }[] = [
    { path: "/tasks", open: "งานใหม่", fields: [["ชื่องาน", id("งานย่อย")], ["กำหนดส่ง", day(1)], ["สถานะ", "กำลังดำเนินการ"]], count: () => app.db.task.count({ where: { title: id("งานย่อย"), status: "IN_PROGRESS" } }) },
    { path: "/suppliers", open: "เพิ่มซัพพลายเออร์", fields: [["ชื่อ", id("ซัพ")], ["อีเมล", "s@example.test"]], count: () => app.db.supplier.count({ where: { name: id("ซัพ") } }) },
    { path: "/subrentals", open: "สร้างคำขอเช่าช่วง", fields: [["ชื่ออุปกรณ์", id("เช่าช่วง")], ["ซัพพลายเออร์", id("ซัพ")], ["จำนวน", "2"], ["อัตราค่าเช่า (บาท)", "300"], ["เริ่ม", day(1)], ["สิ้นสุด", day(3)]], count: () => app.db.subrental.count({ where: { equipmentName: id("เช่าช่วง") } }) },
    { path: "/maintenance", open: "แจ้งซ่อม / บำรุงรักษา", fields: [["อุปกรณ์", id("ไมค์")], ["หมายเลขประจำเครื่อง", id("SN")], ["รายละเอียด", id("ซ่อม")]], count: () => app.db.maintenanceLog.count({ where: { description: id("ซ่อม"), unitId: { not: null } } }) },
    { path: "/inspections", open: "ตรวจสภาพใหม่", fields: [["อุปกรณ์", id("ไมค์")], ["ผลตรวจ", "ไม่ผ่าน"], ["หมายเหตุ", id("ตรวจ")]], count: () => app.db.inspection.count({ where: { notes: id("ตรวจ"), result: "FAIL" } }) },
    { path: "/crew", open: "มอบหมายทีมงาน", fields: [["โปรเจกต์", id("งาน")], ["สมาชิก", `CREW ${app.key}`], ["เริ่ม", day(2)], ["สิ้นสุด", day(3)]], count: () => app.db.assignment.count({ where: { project: { code: id("PRJ") } } }) },
    { path: "/transport", open: "เพิ่มรถ", fields: [["ทะเบียนรถ", id("รถ")], ["ชื่อรถ", "รถตู้"]], count: () => app.db.vehicle.count({ where: { plate: id("รถ") } }) },
  ];
  for (const form of forms) {
    await ui.go(form.path);
    await ui.press(form.open);
    for (const [label, value] of form.fields) await ui.fill(label, value);
    await ui.save();
    expect(await form.count(), form.path).toBe(1);
    await ui.sees(form.path === "/maintenance" ? id("ซ่อม") : form.path === "/inspections" ? id("ตรวจ") : form.path === "/crew" ? id("งาน") : form.fields[0][1]);
  }
  await app.db.vehicle.update({ where: { plate: id("รถ") }, data: { name: id("ตู้") } });
  await ui.go("/transport");
  await ui.press("จัดรถขนส่ง");
  await ui.fill("รถ", id("ตู้"));
  await ui.fill("วันและเวลานัดหมาย", day(2));
  await ui.fill("ต้นทาง", id("ต้นทาง"));
  await ui.fill("ปลายทาง", "หน้างาน");
  await ui.save();
  // 09:00 is the default hour, in Thai time.
  expect((await app.db.transportTrip.findFirstOrThrow({ where: { from: id("ต้นทาง") } })).scheduledAt.toISOString()).toBe(`${day(2)}T02:00:00.000Z`);
});

test("operations: edit, finish a repair, delete, filter by date", async () => {
  const search = (path: string, text: string) => ui.go(`${path}?q=${encodeURIComponent(text)}`);
  for (const status of ["กำลังดำเนินการ", "เสร็จแล้ว"]) {
    await search("/maintenance", id("ซ่อม"));
    await ui.press("แก้ไข");
    await ui.fill("สถานะ", status);
    await ui.fill("ค่าใช้จ่าย (บาท)", "150.50");
    await ui.save();
  }
  const repair = await app.db.maintenanceLog.findFirstOrThrow({ where: { description: id("ซ่อม") }, include: { unit: true } });
  expect([repair.status, Number(repair.cost), repair.unit?.status]).toEqual(["DONE", 150.5, "AVAILABLE"]);

  await search("/tasks", id("งานย่อย"));
  await ui.press("กำหนดส่ง");
  await ui.press("เดือนก่อน");
  await ui.sees("ไม่พบรายการ");
  await search("/tasks", id("งานย่อย"));
  await ui.press("กำหนดส่ง");
  await ui.pickDay(day(1));
  await ui.pickDay(day(1));
  await ui.sees(id("งานย่อย"));
  await ui.press("ลบ");
  await ui.save("ลบรายการ");
  expect(await app.db.task.count({ where: { title: id("งานย่อย") } })).toBe(0);
});

test("CSV exports contain the rows", async () => {
  for (const path of ["/customers", "/projects", "/quotations", "/contracts", "/invoices", "/invoices/payments"]) {
    await ui.go(path);
    await ui.page.evaluate(() => {
      const original = URL.createObjectURL.bind(URL);
      URL.createObjectURL = (blob: Blob) => { void blob.text().then((text) => document.body.setAttribute("data-csv", text)); return original(blob); };
    });
    await ui.press("ส่งออก CSV");
    await ui.until(() => (document.body.dataset.csv ?? "").split("\r\n").length > 1, `CSV from ${path}`);
    expect(await ui.page.evaluate(() => document.body.dataset.csv), path).toContain(key);
  }
});

test("phone: the drawer and the bottom bar navigate", async () => {
  const phone = await Screen.open(browser, app, "WAREHOUSE");
  await phone.page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
  await phone.go("/dashboard");
  await phone.press("สแกน");
  await phone.until(() => location.pathname === "/scanner", "the scanner");
  await phone.press("เมนู");
  await phone.press("ปฏิบัติการคลัง");
  await phone.until(() => location.pathname === "/warehouse" && !document.querySelector("[role=dialog]"), "the warehouse page with the drawer closed");
  expect(phone.problems).toEqual([]);
  await phone.page.close();
});

test("time clock: in and out", async () => {
  await ui.go("/time");
  await ui.press("ลงเวลาเข้างาน");
  await ui.sees("ลงเวลาเข้างานแล้ว");
  await ui.press("ลงเวลาออกงาน");
  await expect.poll(() => app.db.timeLog.count({ where: { userId: app.ids.get("OWNER"), clockOut: { not: null } } })).toBe(1);
});

test("public booking request reaches the team", async () => {
  const guest = await Screen.open(browser, app);
  await guest.go("/book");
  await guest.fill("ชื่อผู้ติดต่อ", id("ผู้เช่า"));
  await guest.fill("อีเมล", "guest@example.test");
  await guest.fill("เริ่มใช้งาน", day(4));
  await guest.fill("สิ้นสุด", day(5));
  await guest.fill("อุปกรณ์ จำนวน และรายละเอียดงาน", "ไมค์ 4 ตัว");
  await guest.press("ส่งคำขอ");
  await expect.poll(() => app.db.bookingRequest.count({ where: { name: id("ผู้เช่า") } })).toBe(1);
  expect(guest.problems).toEqual([]);
  await guest.page.close();
  await ui.go("/booking-requests");
  await ui.sees(id("ผู้เช่า"));
  await ui.page.evaluate((name) => {
    const card = [...document.querySelectorAll("h2")].find((el) => el.textContent === name)?.closest("[data-slot=root]");
    card?.setAttribute("data-test", "request");
  }, id("ผู้เช่า"));
  await ui.choose("สถานะคำขอ", "ติดต่อแล้ว", "[data-test=request]");
  await expect.poll(async () => (await app.db.bookingRequest.findFirstOrThrow({ where: { name: id("ผู้เช่า") } })).status).toBe("CONTACTED");
});

test("search, theme and language", async () => {
  await ui.go("/dashboard");
  const modifier = process.platform === "darwin" ? "Meta" : "Control";
  await ui.page.keyboard.down(modifier);
  await ui.page.keyboard.press("k");
  await ui.page.keyboard.up(modifier);
  await ui.fill("คำค้น", id("งาน"));
  await ui.press("ค้นหา");
  await ui.sees(id("PRJ"));

  await ui.go("/dashboard");
  for (const [label, dark] of [["มืด", true], ["สว่าง", false]] as const) {
    await ui.press("เมนูผู้ใช้");
    await ui.press(label);
    expect(await ui.page.evaluate(() => document.documentElement.classList.contains("dark"))).toBe(dark);
    await ui.go("/dashboard");
  }
  await ui.press("เมนูผู้ใช้");
  await ui.press("English");
  await ui.sees("Dashboard");
  await ui.press("เมนูผู้ใช้");
  await ui.press("ภาษาไทย");
  await ui.sees("แดชบอร์ด");
});

test("settings: company details and a new user", async () => {
  await ui.go("/settings");
  await ui.fill("ชื่อบริษัท (ไทย)", id("บริษัท"));
  await ui.fill("เลขประจำตัวผู้เสียภาษี", "123");
  await ui.press("บันทึก");
  await ui.sees("ต้องเป็นตัวเลข 13 หลัก");
  await ui.fill("เลขประจำตัวผู้เสียภาษี", "0105500000000");
  await ui.press("เพิ่มบัญชี");
  await ui.page.type('input[aria-label="ชื่อธนาคาร"]', "ธนาคารทดสอบ");
  await ui.page.type('input[aria-label="เลขที่บัญชี"]', "000-0-00000-0");
  await ui.press("บันทึก");
  await ui.sees("บันทึกข้อมูลบริษัทแล้ว");
  await ui.sees(id("บริษัท"));
  expect(await app.db.companyProfile.findFirst()).toMatchObject({ nameTh: id("บริษัท"), banks: [{ name: "ธนาคารทดสอบ", account: "000-0-00000-0", logo: null }] });

  await ui.go("/settings?tab=users");
  await ui.press("เพิ่มผู้ใช้");
  await ui.fill("อีเมล", `new-${key}@example.test`);
  await ui.fill("ชื่อ", id("ผู้ใช้"));
  await ui.fill("บทบาท", "ฝ่ายขาย");
  await ui.fill("รหัสผ่าน", "new-user-password-1");
  await ui.save();
  expect(await app.db.user.count({ where: { email: `new-${key}@example.test`, role: "SALES" } })).toBe(1);

  const now = () => app.db.user.findUniqueOrThrow({ where: { email: `new-${key}@example.test` } });
  await ui.page.type('main input[placeholder="ค้นหา"]', `new-${key}`);
  await ui.press("แก้ไขผู้ใช้");
  await ui.fill("บทบาท", "ช่างเทคนิค");
  await ui.save();
  expect((await now()).role).toBe("TECHNICIAN");
  await ui.press("ปิดใช้งาน");
  await expect.poll(async () => (await now()).isActive).toBe(false);
});

test("a role only sees what the owner allows", async () => {
  const sales = await Screen.open(browser, app, "SALES");
  const menu = () => sales.page.$$eval("aside nav a", (links) => links.map((link) => link.getAttribute("href")));
  expect(await menu()).toContain("/customers");
  expect(await menu()).not.toContain("/settings");
  try {
    await ui.go("/settings?tab=roles");
    await ui.press("ฝ่ายขาย");
    const row = await ui.page.$("[aria-labelledby=section-customers]");
    await (await row?.$$("button"))?.[0].click();
    await ui.press("บันทึกสิทธิ์");
    await ui.sees("บันทึกสิทธิ์ ฝ่ายขาย แล้ว");
    await sales.go("/customers");
    expect(new URL(sales.page.url()).pathname).toBe("/dashboard");
    expect(await menu()).not.toContain("/customers");
  } finally {
    await app.db.rolePermission.deleteMany();
  }
  await sales.press("เมนูผู้ใช้");
  await sales.press("ออกจากระบบ");
  await sales.until(() => location.pathname === "/login", "sign-in page after signing out");
  expect(sales.problems).toEqual([]);
});

test("every button with text stands out from its background, light and dark", async () => {
  const project = await app.db.project.findUniqueOrThrow({ where: { code: id("PRJ") } });
  const item = await app.db.equipment.findUniqueOrThrow({ where: { sku: id("SKU") } });
  const invoice = await app.db.invoice.findUniqueOrThrow({ where: { number: id("INV") } });
  const pages = ["/dashboard", "/tasks", "/projects", "/projects?view=calendar", `/projects/${project.id}`, "/projects/new", "/planning", "/timeline", "/quotations", "/contracts", "/rentals", "/rentals/kits",
    "/booking-requests", "/catalog", `/catalog/${item.id}`, "/catalog/collections", "/inventory", "/warehouse", "/scanner", "/scanner?mode=out", "/scanner/labels", "/scanner/loadout", "/rfid", "/subrentals", "/maintenance",
    "/inspections", "/crew", "/transport", "/time", "/customers", "/suppliers", "/invoices", `/invoices/${invoice.id}`, "/invoices/payments", "/reports", "/documents", "/audit", "/settings", "/settings?tab=users", "/settings?tab=roles", "/book"];
  const faint: string[] = [];
  for (const theme of ["light", "dark"]) {
    await ui.page.evaluate((value) => localStorage.setItem("nuxt-color-mode", value), theme);
    for (const path of pages) {
      await ui.go(path);
      faint.push(...(await ui.page.evaluate(() => {
        const canvas = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
        if (!canvas) throw new Error("no canvas");
        /** Paints the layers behind an element, outermost first, and reads the colour that results. */
        const colour = (el: Element | null) => {
          const layers: string[] = [];
          for (let node = el; node; node = node.parentElement) layers.unshift(getComputedStyle(node).backgroundColor);
          canvas.fillStyle = "white";
          canvas.fillRect(0, 0, 1, 1);
          for (const layer of layers) { canvas.fillStyle = layer; canvas.fillRect(0, 0, 1, 1); }
          return [...canvas.getImageData(0, 0, 1, 1).data].slice(0, 3);
        };
        const light = (rgb: number[]) => rgb.map((v) => v / 255).map((v) => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4).reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
        const contrast = (a: number[], b: number[]) => { const [x, y] = [light(a), light(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
        return [...document.querySelectorAll<HTMLElement>("main [data-slot=base]")]
          .filter((el) => el.matches("button,a") && el.offsetParent && el.innerText.trim() && !el.hasAttribute("disabled") && !/underline|p-0/.test(el.className))
          .filter((el) => !el.matches("[role=tab],[role=combobox]") && !el.closest("[data-link]"))
          .flatMap((el) => {
            const style = getComputedStyle(el);
            const outlined = style.boxShadow.includes("inset") || parseFloat(style.borderTopWidth) > 0;
            const [own, behind] = [colour(el), colour(el.parentElement)];
            canvas.fillStyle = style.color;
            canvas.fillRect(0, 0, 1, 1);
            const text = [...canvas.getImageData(0, 0, 1, 1).data].slice(0, 3);
            const name = el.innerText.trim().replace(/\s+/g, " ").slice(0, 30);
            return [
              ...(!outlined && style.backgroundImage === "none" && contrast(own, behind) < 1.12 ? [`no fill: ${name}`] : []),
              ...(contrast(text, own) < 4.5 ? [`text ${contrast(text, own).toFixed(1)}: ${name}`] : []),
            ];
          });
      })).map((problem) => `${theme} ${path} ${problem}`));
    }
  }
  expect([...new Set(faint)]).toEqual([]);
}, 240_000);

test("no page threw an error or got a server error along the way", () => expect(ui.problems).toEqual([]));
