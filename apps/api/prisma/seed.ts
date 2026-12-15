import { PrismaClient } from "@prisma/client";
import * as bcrypt from "bcryptjs";
import { seedDemoJobs } from "./seed-demo-jobs";

const prisma = new PrismaClient();

const demoUsers = [
  { email: "owner@rentflow.demo", name: "อัครเดช วัฒนกุล", role: "OWNER" },
  { email: "pm@rentflow.demo", name: "นันทนา ศรีสวัสดิ์", role: "PROJECT_MANAGER" },
  { email: "sales@rentflow.demo", name: "ภัทรพล ขายดี", role: "SALES" },
  { email: "warehouse@rentflow.demo", name: "สมพงษ์ คลังดี", role: "WAREHOUSE" },
  { email: "tech@rentflow.demo", name: "เอกชัย ซ่อมเก่ง", role: "TECHNICIAN" },
  { email: "finance@rentflow.demo", name: "จันทร์เพ็ญ บัญชีดี", role: "FINANCE" },
  { email: "crew@rentflow.demo", name: "สมชาย ใจดี", role: "CREW" },
];

const categories = [
  { name: "ไลน์อะเรย์", slug: "line-array", icon: "solar:speaker-2-linear" },
  { name: "ซับวูฟเฟอร์", slug: "subwoofer", icon: "solar:speaker-linear" },
  { name: "มูฟวิงเฮด", slug: "moving-head", icon: "solar:lightbulb-linear" },
  { name: "จอ LED", slug: "led-wall", icon: "solar:monitor-linear" },
  { name: "มิกเซอร์", slug: "mixer", icon: "solar:slider-horizontal-linear" },
  { name: "ไมโครโฟน", slug: "microphone", icon: "solar:microphone-linear" },
  { name: "แสง", slug: "lighting", icon: "solar:sun-linear" },
  { name: "โครงสร้าง", slug: "rigging", icon: "solar:buildings-linear" },
];

const equipment = [
  { sku: "RCF-HDL30A", name: "RCF HDL 30-A Active Line Array", brand: "RCF", model: "HDL 30-A", category: "line-array", dailyRate: 1500, totalQty: 24 },
  { sku: "JBL-VTXA12", name: "JBL VTX A12 Line Array Element", brand: "JBL", model: "VTX A12", category: "line-array", dailyRate: 1200, totalQty: 48 },
  { sku: "JBL-VTXB28", name: 'JBL VTX B28 Dual 18" Subwoofer', brand: "JBL", model: "VTX B28", category: "subwoofer", dailyRate: 1800, totalQty: 16 },
  { sku: "BEAM-230W7R", name: "Beam 230W 7R Moving Head", brand: "Clay Paky", model: "Sharpy", category: "moving-head", dailyRate: 900, totalQty: 20 },
  { sku: "LED-P39", name: "LED Wall P3.9 Indoor", brand: "Absen", model: "PL3.9", category: "led-wall", dailyRate: 2500, totalQty: 30 },
  { sku: "YAMAHA-QL1", name: "Yamaha QL1 Digital Mixer", brand: "Yamaha", model: "QL1", category: "mixer", dailyRate: 2000, totalQty: 4 },
  { sku: "SHURE-ULXD", name: "Shure ULXD4D Wireless Mic System", brand: "Shure", model: "ULXD4D", category: "microphone", dailyRate: 600, totalQty: 24 },
  { sku: "ROBE-SPOT", name: "Robe BMFL Blade Spot", brand: "Robe", model: "BMFL", category: "lighting", dailyRate: 1400, totalQty: 12 },
];

const customers = [
  { name: "บริษัท บิวตี้ เน็กซ์ คอสเมติกส์ จำกัด", type: "COMPANY", province: "กรุงเทพมหานคร" },
  { name: "บริษัท ไทยเทค คอร์ปอเรชั่น จำกัด", type: "COMPANY", province: "กรุงเทพมหานคร" },
  { name: "โรงพยาบาล ฟาร์มาเฮลธ์", type: "COMPANY", province: "กรุงเทพมหานคร" },
  { name: "คุณศิริพร & คุณณัฐวุฒิ", type: "PERSON", province: "ชลบุรี" },
  { name: "มหาวิทยาลัยราชพฤกษ์", type: "COMPANY", province: "นนทบุรี" },
  { name: "รีสอร์ต ลากูน หัวหิน", type: "COMPANY", province: "ประจวบคีรีขันธ์" },
];

const main = async () => {
  const email = process.env.RENTFLOW_OWNER_EMAIL?.trim().toLowerCase();
  const password = process.env.RENTFLOW_OWNER_PASSWORD;
  if (!email || !password || Buffer.byteLength(password) < 12 || Buffer.byteLength(password) > 72) {
    throw new Error("Set RENTFLOW_OWNER_EMAIL and RENTFLOW_OWNER_PASSWORD (12–72 bytes).");
  }

  await prisma.user.upsert({
    where: { email },
    update: {},
    create: { email, name: "ผู้ดูแลระบบ", role: "OWNER", passwordHash: await bcrypt.hash(password, 12) },
  });
  await prisma.warehouse.upsert({
    where: { code: "MAIN" },
    update: {},
    create: { code: "MAIN", name: "คลังหลัก" },
  });
  if (process.env.RENTFLOW_SEED_DEMO !== "true") return;
  if (process.env.NODE_ENV === "production") throw new Error("Demo seed is restricted to development databases.");
  const demoPassword = process.env.RENTFLOW_DEMO_PASSWORD;
  if (!demoPassword || Buffer.byteLength(demoPassword) < 12 || Buffer.byteLength(demoPassword) > 72) {
    throw new Error("Set RENTFLOW_DEMO_PASSWORD (12–72 bytes) when seeding demo data.");
  }

  console.log("Seeding RentFlow demo data...");

  // Users
  const passwordHash = await bcrypt.hash(demoPassword, 12);
  for (const u of demoUsers) {
    await prisma.user.upsert({
      where: { email: u.email },
      update: {},
      create: { ...u, passwordHash },
    });
  }
  console.log(`✓ ${demoUsers.length} users`);

  // Categories
  for (const c of categories) {
    await prisma.category.upsert({
      where: { slug: c.slug },
      update: {},
      create: c,
    });
  }
  console.log(`✓ ${categories.length} categories`);

  // Warehouses
  await prisma.warehouse.upsert({
    where: { code: "WH-01" },
    update: {},
    create: { name: "คลังกลางบางนา", code: "WH-01", location: "กรุงเทพมหานคร" },
  });
  console.log("✓ 1 warehouse");

  // Equipment + units
  const warehouse = await prisma.warehouse.findUnique({ where: { code: "WH-01" } });
  for (const e of equipment) {
    const cat = await prisma.category.findUnique({ where: { slug: e.category } });
    const existing = await prisma.equipment.findUnique({ where: { sku: e.sku } });
    if (existing) continue;

    const created = await prisma.equipment.create({
      data: {
        sku: e.sku,
        name: e.name,
        brand: e.brand,
        model: e.model,
        category: e.category,
        dailyRate: e.dailyRate,
        totalQty: e.totalQty,
        availableQty: e.totalQty,
        ...(cat ? { categoryRef: { connect: { id: cat.id } } } : {}),
      },
    });

    // Create units
    for (let i = 1; i <= e.totalQty; i++) {
      const serial = `${e.sku}-${String(i).padStart(4, "0")}`;
      await prisma.equipmentUnit.upsert({
        where: { serialNumber: serial },
        update: {},
        create: {
          serialNumber: serial,
          equipmentId: created.id,
          warehouseId: warehouse?.id,
          status: "AVAILABLE",
        },
      });
    }
  }
  console.log(`✓ ${equipment.length} equipment items with units`);

  // Customers
  for (const c of customers) {
    const existing = await prisma.customer.findFirst({ where: { name: c.name } });
    if (!existing) {
      await prisma.customer.create({ data: c });
    }
  }
  console.log(`✓ ${customers.length} customers`);

  await seedDemoJobs(prisma);
  console.log("✓ demo jobs");

  console.log("Seed complete!");
};

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });