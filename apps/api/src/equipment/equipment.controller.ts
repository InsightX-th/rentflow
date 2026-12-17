import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Delete,
  Get,
  NotFoundException,
  Param,
  Patch,
  Post,
  Put,
  Query,
  Req,
  StreamableFile,
  UploadedFile,
  UploadedFiles,
  UseFilters,
  UseInterceptors,
} from "@nestjs/common";
import { FileInterceptor, FilesInterceptor } from "@nestjs/platform-express";
import { plainToInstance } from "class-transformer";
import { validate, type ValidationError } from "class-validator";
import { randomUUID } from "node:crypto";
import { MediaStorage } from "../common/media-storage";
import { PrismaService } from "../prisma/prisma.service";
import { Prisma } from "@prisma/client";

import { canAccess } from "../auth/permissions";
import type { SessionRequest } from "../auth/session.guard";
import { findBadText } from "../common/clean-text.guard";
import { EquipmentDto, ProductDto, type PhotoRefDto } from "./equipment.dto";
import { activeReservations, setTotalStock } from "../rentals/stock";
import { lockRow, prismaJson, referenceId, required, WorkflowErrors } from "../rentals/workflow";

/** Attributes are a short list of named values, such as กำลังขับ: 1800W. */
const checkAttributes = (spec: unknown) => {
  if (spec === undefined || spec === null) return;
  const valid = Array.isArray(spec) && spec.length <= 50 && spec.every((row) =>
    row && typeof row === "object" && !Array.isArray(row) && Object.keys(row).every((key) => key === "name" || key === "value") &&
    typeof row.name === "string" && row.name.trim().length > 0 && row.name.length <= 80 &&
    typeof row.value === "string" && row.value.trim().length > 0 && row.value.length <= 200);
  if (!valid) throw new BadRequestException("คุณสมบัติสินค้าต้องมีชื่อและค่า ชื่อไม่เกิน 80 ตัวอักษร ค่าไม่เกิน 200 ตัวอักษร สูงสุด 50 รายการ");
};

const equipmentFields = ({ supplier, supplierId, categoryRef, categoryId, spec, totalQty, availableQty, ...fields }: EquipmentDto) => {
  checkAttributes(spec);
  return {
    ...fields, totalQty, availableQty,
    supplierId: referenceId(supplierId, supplier, "supplierId"),
    categoryId: referenceId(categoryId, categoryRef, "categoryId"),
    spec: prismaJson(spec),
  };
};

/** Accepted photo types, recognised by their first bytes rather than the name the browser sent. */
const IMAGE_TYPES: readonly { type: string; ext: string; matches: (head: Buffer) => boolean }[] = [
  { type: "image/png", ext: "png", matches: (head) => head.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) },
  { type: "image/jpeg", ext: "jpg", matches: (head) => head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff },
  { type: "image/webp", ext: "webp", matches: (head) => head.toString("ascii", 0, 4) === "RIFF" && head.toString("ascii", 8, 12) === "WEBP" },
];
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const MAX_IMAGES = 20;
const imageFields = { id: true, contentType: true, sizeBytes: true, sortOrder: true } satisfies Prisma.EquipmentImageSelect;
const imageOrder = [{ sortOrder: "asc" }, { createdAt: "asc" }] satisfies Prisma.EquipmentImageOrderByWithRelationInput[];
const CONDITION_REQUIRED = "กรุณาระบุสภาพสินค้า (%)";
const variantFields = {
  id: true, sku: true, name: true, conditionPercent: true, dailyRate: true, promoRate: true, rateType: true,
  totalQty: true, availableQty: true, status: true, imageUrl: true,
  images: { select: imageFields, orderBy: imageOrder, take: 1 },
} satisfies Prisma.EquipmentSelect;

/**
 * A condition variant hangs under one parent model, one level deep, and the promotional
 * rate must undercut the normal one. Checked against the row as it will be after the write.
 */
const checkVariant = async (
  tx: Prisma.TransactionClient, id: string | null,
  next: { dailyRate: Prisma.Decimal | string | number; promoRate: Prisma.Decimal | string | number | null; parentId: string | null; slug: string | null },
) => {
  if (next.slug && next.parentId) throw new BadRequestException("slug ใส่ได้เฉพาะสินค้าหลัก");
  if (next.promoRate !== null && Number(next.promoRate) >= Number(next.dailyRate)) {
    throw new BadRequestException("ค่าเช่าโปรโมชันต้องน้อยกว่าค่าเช่าปกติ");
  }
  if (!next.parentId) return;
  if (next.parentId === id) throw new BadRequestException("สินค้าเป็นสภาพของตัวเองไม่ได้");
  const parent = await tx.equipment.findUnique({ where: { id: next.parentId }, select: { parentId: true } });
  if (!parent) throw new BadRequestException("ไม่พบสินค้าหลักที่เลือก");
  if (parent.parentId) throw new BadRequestException("สินค้าหลักต้องไม่เป็นสภาพของสินค้าอื่น");
  if (id && await tx.equipment.count({ where: { parentId: id } })) {
    throw new BadRequestException("สินค้านี้มีสภาพอื่นอยู่ใต้ตัวเอง จึงย้ายไปอยู่ใต้สินค้าอื่นไม่ได้");
  }
};

const supplierProjection = (req: SessionRequest): boolean | Prisma.SupplierDefaultArgs => {
  return canAccess(req.user, "/api/suppliers", "GET")
    ? true : { select: { id: true, name: true } };
};

type Tx = Prisma.TransactionClient;
type ImageKind = (typeof IMAGE_TYPES)[number];
const MAX_PRODUCT_FILES = 60;
const MAX_PRODUCT_BYTES = 90 * 1024 * 1024;

const createIn = async (tx: Tx, body: EquipmentDto) => {
  const { totalQty = 0, availableQty = totalQty, ...data } = equipmentFields(body);
  if (availableQty !== totalQty) throw new BadRequestException("จำนวนว่างเริ่มต้นต้องเท่ากับจำนวนทั้งหมด");
  if (data.conditionPercent == null) throw new BadRequestException(CONDITION_REQUIRED);
  const dailyRate = required(data.dailyRate, "dailyRate");
  await checkVariant(tx, null, { dailyRate, promoRate: data.promoRate ?? null, parentId: data.parentId ?? null, slug: data.slug ?? null });
  return tx.equipment.create({
    data: {
      ...data, totalQty, availableQty, dailyRate,
      sku: required(data.sku, "sku"), name: required(data.name, "name"),
      brand: required(data.brand, "brand"), model: required(data.model, "model"),
      category: required(data.category, "category"),
    },
  });
};

const updateIn = async (tx: Tx, id: string, body: EquipmentDto) => {
  const { totalQty, availableQty, ...data } = equipmentFields(body);
  if (data.conditionPercent === null) throw new BadRequestException(CONDITION_REQUIRED);
  await lockRow(tx, "equipment", id);
  const current = totalQty === undefined
    ? await tx.equipment.findUniqueOrThrow({ where: { id } })
    : await setTotalStock(tx, id, totalQty);
  if (availableQty !== undefined && availableQty !== current.availableQty) {
    throw new BadRequestException("availableQty is calculated from stock and checkout movements");
  }
  if (data.status && ["MAINTENANCE", "RETIRED"].includes(data.status) &&
      await tx.reservation.count({ where: { equipmentId: id, status: { in: activeReservations } } })) {
    throw new ConflictException("เปลี่ยนสถานะไม่ได้ ยังมีการจองหรือออกงานอยู่");
  }
  await checkVariant(tx, id, {
    dailyRate: data.dailyRate ?? current.dailyRate,
    promoRate: data.promoRate === undefined ? current.promoRate : data.promoRate,
    parentId: data.parentId === undefined ? current.parentId : data.parentId,
    slug: data.slug === undefined ? current.slug : data.slug,
  });
  return tx.equipment.update({ where: { id }, data });
};

/** Deletes one equipment row; returns it with the storage keys of its photos, to remove after commit. */
const removeIn = async (tx: Tx, id: string) => {
  await lockRow(tx, "equipment", id);
  if (await tx.stockMove.count({ where: { equipmentId: id } })) {
    throw new ConflictException("ลบไม่ได้ อุปกรณ์นี้มีประวัติการเคลื่อนไหว");
  }
  if (await tx.equipment.count({ where: { parentId: id } })) {
    throw new ConflictException("ลบไม่ได้ ยังมีสภาพอื่นของสินค้านี้อยู่ ย้ายหรือลบสภาพเหล่านั้นก่อน");
  }
  const images = await tx.equipmentImage.findMany({ where: { equipmentId: id }, select: { key: true } });
  return { removed: await tx.equipment.delete({ where: { id } }), keys: images.map((image) => image.key) };
};

const messages = (errors: ValidationError[]): string[] =>
  errors.flatMap((error) => [...Object.values(error.constraints ?? {}), ...messages(error.children ?? [])]);

/** The product arrives as a JSON form field, which the global ValidationPipe cannot see into. */
const parseProduct = async (raw: string | undefined): Promise<ProductDto> => {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw ?? "");
  } catch {
    throw new BadRequestException("ข้อมูลสินค้าไม่ถูกต้อง");
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new BadRequestException("ข้อมูลสินค้าไม่ถูกต้อง");
  const product = plainToInstance(ProductDto, parsed);
  const errors = await validate(product, { whitelist: true, forbidNonWhitelisted: true });
  if (errors.length) throw new BadRequestException(messages(errors));
  if (findBadText(product)) throw new BadRequestException("ข้อมูลที่กรอกมีคำที่ไม่เหมาะสม");
  checkAttributes(product.spec);
  return product;
};

/** Everything that can be checked before uploading: photo references, file types and sizes. Returns each file's type. */
const checkProductFiles = (product: ProductDto, files: Express.Multer.File[], rootId: string | null): ImageKind[] => {
  const total = files.reduce((sum, file) => sum + file.size, 0);
  if (total > MAX_PRODUCT_BYTES) throw new BadRequestException("รูปรวมกันต้องไม่เกิน 90MB ต่อการบันทึก");
  const kinds = files.map((file) => {
    const kind = IMAGE_TYPES.find((type) => type.matches(file.buffer));
    if (!kind) throw new BadRequestException("รองรับเฉพาะรูป PNG, JPG และ WebP");
    return kind;
  });
  const [first] = product.conditions;
  if (rootId ? first?.id !== rootId : product.conditions.some((row) => row.id)) {
    throw new BadRequestException("สภาพแรกต้องเป็นสินค้าหลัก");
  }
  if (new Set(product.conditions.map((row) => row.sku.trim())).size < product.conditions.length) {
    throw new BadRequestException("รหัส SKU ของแต่ละสภาพต้องไม่ซ้ำกัน");
  }
  const usedFiles = new Set<number>();
  for (const [index, row] of product.conditions.entries()) {
    if (row.promoRate != null && Number(row.promoRate) >= Number(row.dailyRate)) {
      throw new BadRequestException(`สภาพที่ ${index + 1}: ค่าเช่าโปรโมชันต้องน้อยกว่าค่าเช่าปกติ`);
    }
    if (!row.cover && !row.id) throw new BadRequestException(`สภาพที่ ${index + 1}: กรุณาใส่รูปปกสินค้า`);
    for (const ref of [...(row.cover ? [row.cover] : []), ...row.gallery]) {
      if ((ref.file === undefined) === (ref.image === undefined)) throw new BadRequestException("รูปแต่ละรูปต้องเป็นไฟล์ใหม่หรือรูปเดิมอย่างใดอย่างหนึ่ง");
      if (ref.file !== undefined) {
        if (ref.file >= files.length || usedFiles.has(ref.file)) throw new BadRequestException("ไฟล์รูปไม่ตรงกับข้อมูลสินค้า");
        usedFiles.add(ref.file);
      }
    }
  }
  if (usedFiles.size !== files.length) throw new BadRequestException("ไฟล์รูปไม่ตรงกับข้อมูลสินค้า");
  return kinds;
};

/** Writes the whole product inside one transaction. Returns the top-level id and storage keys no longer used. */
const writeProduct = async (
  tx: Tx, rootId: string | null, product: ProductDto, files: Express.Multer.File[], kinds: ImageKind[], keys: string[],
) => {
  const owned = new Set<string>();
  if (rootId) {
    await lockRow(tx, "equipment", rootId);
    const root = await tx.equipment.findUniqueOrThrow({ where: { id: rootId }, select: { parentId: true, variants: { select: { id: true } } } });
    if (root.parentId) throw new BadRequestException("แก้ทั้งชุดได้จากสินค้าหลักเท่านั้น");
    [rootId, ...root.variants.map((row) => row.id)].forEach((id) => owned.add(id));
  }
  const foreign = [...product.conditions.map((row) => row.id), ...product.removedConditionIds].filter((id): id is string => Boolean(id) && !owned.has(id!));
  if (foreign.length) throw new BadRequestException("มีสภาพที่ไม่ได้อยู่ในสินค้านี้");

  const obsolete: string[] = [];
  // Removed first, so a new condition may reuse a removed one's SKU.
  for (const id of product.removedConditionIds) obsolete.push(...(await removeIn(tx, id)).keys);

  const shared = {
    name: product.name.trim(), brand: product.brand.trim(), model: product.model.trim(), category: product.category.trim(),
    subcategory: product.subcategory?.trim() || null, description: product.description || null,
    spec: (product.spec ?? null) as Prisma.InputJsonValue | null,
  };
  let parentId: string | null = null;
  for (const [index, row] of product.conditions.entries()) {
    const body: EquipmentDto = {
      ...shared, sku: row.sku.trim(), conditionPercent: row.conditionPercent, rateType: row.rateType,
      dailyRate: row.dailyRate, promoRate: row.promoRate ?? null,
      parentId: index === 0 ? null : parentId, slug: index === 0 ? product.slug : null,
    };
    let id: string;
    if (row.id) {
      const current = await tx.equipment.findUniqueOrThrow({ where: { id: row.id }, select: { totalQty: true, imageUrl: true } });
      if (current.totalQty !== row.totalQty) body.totalQty = row.totalQty;
      if (!row.cover && !current.imageUrl) throw new BadRequestException(`สภาพที่ ${index + 1}: กรุณาใส่รูปปกสินค้า`);
      id = (await updateIn(tx, row.id, body)).id;
    } else {
      id = (await createIn(tx, { ...body, totalQty: row.totalQty })).id;
    }
    if (index === 0) parentId = id;
    obsolete.push(...await placeImages(tx, id, [...(row.cover ? [row.cover] : []), ...row.gallery], files, kinds, keys));
  }
  return { id: parentId!, obsolete };
};

/** Makes the photos of one condition exactly `refs`, cover first; returns keys of the photos dropped. */
const placeImages = async (
  tx: Tx, equipmentId: string, refs: PhotoRefDto[], files: Express.Multer.File[], kinds: ImageKind[], keys: string[],
) => {
  const existing = await tx.equipmentImage.findMany({ where: { equipmentId }, select: { id: true, key: true } });
  const kept = new Set(refs.flatMap((ref) => (ref.image ? [ref.image] : [])));
  if ([...kept].some((id) => !existing.some((image) => image.id === id))) throw new BadRequestException("ไม่พบรูปเดิมบางรูปของสินค้านี้");
  const dropped = existing.filter((image) => !kept.has(image.id));
  await tx.equipmentImage.deleteMany({ where: { id: { in: dropped.map((image) => image.id) } } });
  for (const [sortOrder, ref] of refs.entries()) {
    if (ref.image) {
      await tx.equipmentImage.update({ where: { id: ref.image }, data: { sortOrder } });
    } else {
      const file = ref.file!;
      await tx.equipmentImage.create({ data: { equipmentId, key: keys[file]!, contentType: kinds[file]!.type, sizeBytes: files[file]!.size, sortOrder } });
    }
  }
  return dropped.map((image) => image.key);
};

@Controller("equipment")
@UseFilters(WorkflowErrors)
export class EquipmentController {
  constructor(private readonly prisma: PrismaService, private readonly media: MediaStorage) {}

  @Get()
  async findAll(
    @Req() req: SessionRequest,
    @Query("page") page = "1",
    @Query("pageSize") pageSize = "20",
    @Query("search") search?: string,
    @Query("category") category?: string,
    @Query("status") status?: string,
    @Query("rootOnly") rootOnly?: string,
  ) {
    const where: Prisma.EquipmentWhereInput = {};
    // The catalogue lists each product once; its other conditions come along as variants.
    if (rootOnly === "true") where.parentId = null;
    if (search) {
      const matches: Prisma.EquipmentWhereInput[] = [
        { name: { contains: search, mode: "insensitive" } },
        { sku: { contains: search, mode: "insensitive" } },
        { slug: { contains: search, mode: "insensitive" } },
        { brand: { contains: search, mode: "insensitive" } },
        { model: { contains: search, mode: "insensitive" } },
      ];
      // A product is found by any of its conditions too, since only the product is listed.
      where.OR = rootOnly === "true" ? [...matches, { variants: { some: { OR: matches } } }] : matches;
    }
    if (category) where.category = category;
    if (status) where.status = status;

    const p = Math.min(10_000_000, Math.max(1, parseInt(page, 10) || 1));
    const ps = Math.min(100, Math.max(1, parseInt(pageSize, 10) || 20));

    const [items, total] = await this.prisma.$transaction([
      this.prisma.equipment.findMany({
        where,
        include: {
          supplier: supplierProjection(req), categoryRef: true,
          images: { select: imageFields, orderBy: imageOrder, take: 1 },
          variants: rootOnly === "true" ? { select: variantFields, orderBy: [{ conditionPercent: "desc" }, { name: "asc" }] } : false,
        },
        orderBy: { name: "asc" },
        skip: (p - 1) * ps,
        take: ps,
      }),
      this.prisma.equipment.count({ where }),
    ]);

    return { items, total, page: p, pageSize: ps };
  }

  /** Values already in use, offered as choices in the equipment form. Declared before :id. */
  @Get("options")
  async options() {
    const distinct = async (field: "brand" | "model" | "category") =>
      (await this.prisma.equipment.findMany({ distinct: [field], select: { brand: true, model: true, category: true }, orderBy: { [field]: "asc" } }))
        .map((row) => row[field]).filter(Boolean);
    const [brands, models, used, listed, grouped, specs] = await Promise.all([
      distinct("brand"), distinct("model"), distinct("category"),
      this.prisma.category.findMany({ select: { slug: true } }),
      this.prisma.equipment.findMany({ where: { subcategory: { not: null } }, distinct: ["category", "subcategory"], select: { category: true, subcategory: true } }),
      this.prisma.equipment.findMany({ where: { parentId: null, spec: { not: Prisma.AnyNull } }, select: { spec: true } }),
    ]);
    // Subcategories are offered under the category they were used with.
    const subcategories: Record<string, string[]> = {};
    for (const row of grouped) if (row.subcategory) (subcategories[row.category] ??= []).push(row.subcategory);
    const attributes = [...new Set(specs.flatMap((row) => Array.isArray(row.spec) ? row.spec : [])
      .map((entry) => (entry && typeof entry === "object" && !Array.isArray(entry) && typeof entry.name === "string" ? entry.name : ""))
      .filter(Boolean))].sort();
    // Categories set up on the collections page are offered even before any equipment uses them.
    const categories = [...new Set([...used, ...listed.map((row) => row.slug)])].sort();
    return { brands, models, categories, subcategories, attributes };
  }

  @Get(":id")
  async findOne(@Param("id") id: string, @Req() req: SessionRequest) {
    const inventory = canAccess(req.user, "/api/inventory", "GET");
    return this.prisma.equipment.findUnique({
      where: { id },
      include: {
        supplier: supplierProjection(req),
        categoryRef: true,
        images: { select: imageFields, orderBy: imageOrder },
        parent: { select: { ...variantFields, variants: { select: variantFields } } },
        variants: { select: variantFields, orderBy: [{ conditionPercent: "desc" }, { name: "asc" }] },
        units: inventory ? { include: { warehouse: { select: { id: true, name: true } } } } : false,
        maintenanceLogs: inventory ? { orderBy: { createdAt: "desc" }, take: 10 } : false,
      },
    });
  }

  @Post()
  create(@Body() body: EquipmentDto) {
    return this.prisma.$transaction((tx) => createIn(tx, body));
  }

  @Patch(":id")
  update(@Param("id") id: string, @Body() body: EquipmentDto) {
    return this.prisma.$transaction((tx) => updateIn(tx, id, body));
  }

  @Delete(":id")
  async remove(@Param("id") id: string) {
    const { removed, keys } = await this.prisma.$transaction((tx) => removeIn(tx, id));
    await this.media.remove(keys);
    return removed;
  }

  /** Creates a product with all its conditions and photos, or nothing at all. */
  @Post("products")
  @UseInterceptors(FilesInterceptor("files", MAX_PRODUCT_FILES, { limits: { fileSize: MAX_IMAGE_BYTES } }))
  createProduct(@Body("product") product: string | undefined, @UploadedFiles() files: Express.Multer.File[] = []) {
    return this.saveProduct(null, product, files);
  }

  /** Replaces a product's details, conditions and photos in one go; `id` is its top-level equipment. */
  @Put("products/:id")
  @UseInterceptors(FilesInterceptor("files", MAX_PRODUCT_FILES, { limits: { fileSize: MAX_IMAGE_BYTES } }))
  updateProduct(@Param("id") id: string, @Body("product") product: string | undefined, @UploadedFiles() files: Express.Multer.File[] = []) {
    return this.saveProduct(id, product, files);
  }

  private async saveProduct(rootId: string | null, raw: string | undefined, files: Express.Multer.File[]) {
    const product = await parseProduct(raw);
    const kinds = checkProductFiles(product, files, rootId);

    // Photos go up first: their keys are known before the rows that point at them.
    const uploaded: string[] = [];
    try {
      for (const [index, file] of files.entries()) {
        const kind = kinds[index]!;
        const key = `equipment/${randomUUID()}.${kind.ext}`;
        await this.media.put(key, file.buffer, kind.type);
        uploaded.push(key);
      }
    } catch (error) {
      await this.media.remove(uploaded);
      throw error;
    }

    let saved: { id: string; obsolete: string[] };
    try {
      saved = await this.prisma.$transaction((tx) => writeProduct(tx, rootId, product, files, kinds, uploaded));
    } catch (error) {
      // Nothing was written, so the photos just sent are orphans.
      await this.media.remove(uploaded);
      throw error;
    }
    await this.media.remove(saved.obsolete);
    return { id: saved.id };
  }

  @Post(":id/images")
  @UseInterceptors(FileInterceptor("file", { limits: { fileSize: MAX_IMAGE_BYTES, files: 1 } }))
  async addImage(@Param("id") id: string, @UploadedFile() file?: Express.Multer.File) {
    if (!file?.buffer?.length) throw new BadRequestException("กรุณาเลือกรูปภาพ");
    const kind = IMAGE_TYPES.find((type) => type.matches(file.buffer));
    if (!kind) throw new BadRequestException("รองรับเฉพาะรูป PNG, JPG และ WebP");
    const key = `equipment/${id}/${randomUUID()}.${kind.ext}`;
    // Reserve the slot first so a failed upload leaves no row pointing at a missing object.
    const image = await this.prisma.$transaction(async (tx) => {
      await lockRow(tx, "equipment", id);
      const count = await tx.equipmentImage.count({ where: { equipmentId: id } });
      if (count >= MAX_IMAGES) throw new BadRequestException(`เก็บรูปได้ไม่เกิน ${MAX_IMAGES} รูปต่อสินค้า`);
      const last = await tx.equipmentImage.findFirst({ where: { equipmentId: id }, orderBy: { sortOrder: "desc" }, select: { sortOrder: true } });
      return tx.equipmentImage.create({
        data: { equipmentId: id, key, contentType: kind.type, sizeBytes: file.size, sortOrder: (last?.sortOrder ?? -1) + 1 },
        select: imageFields,
      });
    });
    try {
      await this.media.put(key, file.buffer, kind.type);
    } catch (error) {
      await this.prisma.equipmentImage.delete({ where: { id: image.id } }).catch(() => undefined);
      throw error;
    }
    return image;
  }

  @Get(":id/images/:imageId")
  async image(@Param("id") id: string, @Param("imageId") imageId: string) {
    const image = await this.prisma.equipmentImage.findFirst({ where: { id: imageId, equipmentId: id } });
    if (!image) throw new NotFoundException("ไม่พบรูปภาพ");
    return new StreamableFile(await this.media.get(image.key), {
      type: image.contentType, length: image.sizeBytes,
    });
  }

  /** Makes the photo the cover by moving it ahead of the others. */
  @Patch(":id/images/:imageId/cover")
  async cover(@Param("id") id: string, @Param("imageId") imageId: string) {
    return this.prisma.$transaction(async (tx) => {
      await lockRow(tx, "equipment", id);
      const first = await tx.equipmentImage.findFirst({ where: { equipmentId: id }, orderBy: imageOrder, select: { sortOrder: true } });
      const { count } = await tx.equipmentImage.updateMany({ where: { id: imageId, equipmentId: id }, data: { sortOrder: (first?.sortOrder ?? 0) - 1 } });
      if (!count) throw new NotFoundException("ไม่พบรูปภาพ");
      return tx.equipmentImage.findMany({ where: { equipmentId: id }, select: imageFields, orderBy: imageOrder });
    });
  }

  @Delete(":id/images/:imageId")
  async removeImage(@Param("id") id: string, @Param("imageId") imageId: string) {
    const image = await this.prisma.equipmentImage.findFirst({ where: { id: imageId, equipmentId: id } });
    if (!image) throw new NotFoundException("ไม่พบรูปภาพ");
    await this.prisma.equipmentImage.delete({ where: { id: image.id } });
    await this.media.remove([image.key]);
    return { id: image.id };
  }
}
