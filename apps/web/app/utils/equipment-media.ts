import type { EquipmentImage, Money, RateType } from "~/types/api";

/** Address of an uploaded photo; the proxy checks the session before the API streams it. */
export const equipmentImageSrc = (equipmentId: string, image: Pick<EquipmentImage, "id">): string =>
  `/api/proxy/equipment/${encodeURIComponent(equipmentId)}/images/${encodeURIComponent(image.id)}`;

/** Cover photo: the first uploaded one, else the external image address imported with the product. */
export const equipmentCover = (item: { id: string; imageUrl: string | null; images?: Pick<EquipmentImage, "id">[] }): string | null => {
  const [first] = item.images ?? [];
  return first ? equipmentImageSrc(item.id, first) : item.imageUrl;
};

/** Whole percent the promotional rate takes off the normal one, or null without a real promotion. */
export const promoPercent = (dailyRate: Money, promoRate: Money | null | undefined): number | null => {
  const normal = Number(dailyRate);
  const promo = promoRate == null ? Number.NaN : Number(promoRate);
  if (!(normal > 0) || !Number.isFinite(promo) || promo >= normal) return null;
  return Math.round((1 - promo / normal) * 100);
};

/** A photo in the equipment form: saved (`id`) or chosen and waiting to upload (`file`). */
export interface FormPhoto {
  id?: string;
  file?: File;
  src: string;
}

/** One condition card of the product form; every field is text so inputs never change type. */
export interface ConditionForm {
  key: string;
  id?: string;
  conditionPercent: string;
  sku: string;
  rateType: RateType;
  dailyRate: string;
  promoRate: string;
  totalQty: string;
  /** Imported external image, shown while the condition has no uploaded cover. */
  imageUrl: string | null;
  cover: FormPhoto[];
  gallery: FormPhoto[];
  dropped: string[];
}

/** Problems that stop a condition from saving, in Thai, or an empty list. */
export const conditionProblems = (card: ConditionForm): string[] => {
  const problems: string[] = [];
  const percent = Number(card.conditionPercent);
  if (card.conditionPercent === "" || !Number.isInteger(percent) || percent < 0 || percent > 100) problems.push("ใส่สภาพสินค้าเป็นจำนวนเต็ม 0 ถึง 100");
  if (!card.sku.trim()) problems.push("ใส่รหัส SKU");
  if (card.dailyRate === "") problems.push(card.rateType === "FLAT" ? "ใส่ราคาเหมาจ่าย" : "ใส่ค่าเช่าปกติ/วัน");
  if (card.promoRate !== "" && Number(card.promoRate) >= Number(card.dailyRate)) problems.push("ราคาโปรโมชันต้องน้อยกว่าราคาปกติ");
  if (!card.cover.length && !card.imageUrl) problems.push("ใส่รูปปกสินค้า");
  return problems;
};
