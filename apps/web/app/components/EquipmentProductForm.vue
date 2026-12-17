<template>
  <div class="space-y-6">
    <UAlert v-if="formError" :title="formError" color="error" variant="subtle" icon="solar:danger-triangle-linear" />

    <section class="panel space-y-4 p-5">
      <h2 class="text-sm font-semibold text-default">ข้อมูลสินค้า</h2>
      <UFormField :label="t('catalog.name')" required>
        <UInput v-model="shared.name" class="w-full" />
      </UFormField>
      <UFormField label="Slug (URL สินค้า)" required help="ภาษาอังกฤษตัวเล็ก ตัวเลข และขีด - เช่น vio-l208 ระบบเติมจากยี่ห้อและรุ่นให้ถ้ายังไม่ได้พิมพ์เอง" :error="slugError">
        <UInput v-model="slug" class="w-full font-mono" placeholder="vio-l208" @update:model-value="slugTouched = true" />
      </UFormField>
      <div class="grid gap-4 sm:grid-cols-2">
        <UFormField :label="t('catalog.brand')" required>
          <SuggestInput v-model="shared.brand" :items="options.brands" placeholder="เลือกหรือพิมพ์ยี่ห้อใหม่" />
        </UFormField>
        <UFormField :label="t('catalog.model')" required>
          <SuggestInput v-model="shared.model" :items="options.models" placeholder="เลือกหรือพิมพ์รุ่นใหม่" />
        </UFormField>
        <UFormField :label="t('catalog.category')" required>
          <SuggestInput v-model="shared.category" :items="options.categories" placeholder="เลือกหรือพิมพ์หมวดหมู่ใหม่" />
        </UFormField>
        <UFormField label="หมวดหมู่ย่อย">
          <SuggestInput v-model="shared.subcategory" :items="options.subcategories[shared.category] ?? []" :placeholder="shared.category ? 'เลือกหรือพิมพ์หมวดหมู่ย่อยใหม่' : 'เลือกหมวดหมู่ก่อน'" />
        </UFormField>
      </div>
      <UFormField :label="t('catalog.description')">
        <UTextarea v-model="shared.description" :rows="3" class="w-full" />
      </UFormField>
    </section>

    <section class="panel space-y-4 p-5">
      <div class="flex items-center justify-between gap-2">
        <h2 class="text-sm font-semibold text-default">คุณสมบัติสินค้า</h2>
        <UButton variant="outline" color="neutral" icon="solar:add-circle-linear" @click="attributes.push({ key: seq++, name: '', value: '' })">เพิ่มคุณสมบัติ</UButton>
      </div>
      <p v-if="!attributes.length" class="text-sm text-muted">ยังไม่มีคุณสมบัติ เช่น กำลังขับ 1800W, น้ำหนัก 25 kg</p>
      <div v-for="(row, index) in attributes" :key="row.key" class="grid items-end gap-3 sm:grid-cols-[1fr_1fr_auto]">
        <UFormField :label="`ชื่อคุณสมบัติ ${index + 1}`">
          <SuggestInput v-model="row.name" :items="options.attributes" placeholder="เช่น กำลังขับ" />
        </UFormField>
        <UFormField :label="`ค่า ${index + 1}`">
          <UInput v-model="row.value" class="w-full" placeholder="เช่น 1800W" />
        </UFormField>
        <UButton variant="ghost" color="error" icon="solar:trash-bin-trash-linear" :aria-label="`ลบคุณสมบัติ ${index + 1}`" @click="attributes.splice(index, 1)" />
      </div>
    </section>

    <section class="panel space-y-4 p-5">
      <div class="flex items-center justify-between gap-2">
        <h2 class="text-sm font-semibold text-default">สภาพสินค้า</h2>
        <UButton variant="outline" color="neutral" icon="solar:add-circle-linear" @click="addCard">เพิ่มสภาพสินค้า</UButton>
      </div>
      <p class="text-xs text-muted">แต่ละสภาพมีรูป ราคา จำนวน และรหัส SKU ของตัวเอง สภาพแรกเป็นสภาพหลักของสินค้า</p>
      <EquipmentConditionCard
        v-for="(card, index) in cards"
        :key="card.key"
        v-model="cards[index]!"
        :removable="index > 0"
        :show-problems="tried"
        @remove="askRemove(index)"
      />
    </section>

    <div class="flex justify-end gap-2">
      <UButton variant="outline" color="neutral" :disabled="saving" @click="emit('cancel')">{{ t("common.cancel") }}</UButton>
      <UButton color="primary" :loading="saving" @click="save">{{ t("common.save") }}</UButton>
    </div>

    <ConfirmDialog
      :open="removing !== null"
      title="ลบสภาพสินค้า"
      message="ลบสภาพนี้ออกจากสินค้า? ถ้าบันทึกไปแล้วจะลบรุ่นนี้ออกจากระบบเมื่อกดบันทึก"
      @confirm="removeCard"
      @cancel="removing = null"
    />
  </div>
</template>

<script setup lang="ts">
import { isCleanText } from "@rentflow/shared";
import type { EquipmentDetail, EquipmentOptions } from "~/types/api";
import type { ConditionForm, FormPhoto } from "~/utils/equipment-media";

/** Product to edit: its top-level equipment id. Without it the form creates a new product. */
const props = defineProps<{ productId?: string }>();
const emit = defineEmits<{ saved: [rootId: string]; cancel: [] }>();

const { t } = useI18n();
const api = useApi();
const toast = useToast();

const shared = reactive({ name: "", brand: "", model: "", category: "", subcategory: "", description: "" });
const attributes = ref<{ key: number; name: string; value: string }[]>([]);
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const slug = ref("");
/** Once typed by hand the slug no longer follows brand and model. */
const slugTouched = ref(false);
const toSlug = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 120);
watch(() => [shared.brand, shared.model], () => {
  if (!slugTouched.value) slug.value = toSlug(`${shared.brand} ${shared.model}`);
});
const slugError = computed(() => (slug.value && !SLUG.test(slug.value) ? "ใช้ได้เฉพาะ a-z 0-9 และขีด - ไม่ขึ้นต้นหรือลงท้ายด้วยขีด" : undefined));
const options = ref<EquipmentOptions>({ brands: [], models: [], categories: [], subcategories: {}, attributes: [] });
let seq = 0;
const blankCard = (): ConditionForm => ({
  key: `card-${seq++}`, conditionPercent: "", sku: "", rateType: "DAILY", dailyRate: "", promoRate: "", totalQty: "",
  imageUrl: null, cover: [], gallery: [], dropped: [],
});
const cards = ref<ConditionForm[]>([blankCard()]);
/** Saved conditions taken out of the form, deleted on save. */
const removedIds = ref<string[]>([]);
const formError = ref("");
const tried = ref(false);
const saving = ref(false);

const toCard = (detail: EquipmentDetail): ConditionForm => {
  const photos: FormPhoto[] = detail.images.map((image) => ({ id: image.id, src: equipmentImageSrc(detail.id, image) }));
  return {
    key: `card-${seq++}`, id: detail.id,
    conditionPercent: detail.conditionPercent == null ? "" : String(detail.conditionPercent),
    sku: detail.sku, rateType: detail.rateType, dailyRate: String(detail.dailyRate), promoRate: detail.promoRate == null ? "" : String(detail.promoRate),
    totalQty: String(detail.totalQty), imageUrl: detail.imageUrl,
    cover: photos.slice(0, 1), gallery: photos.slice(1), dropped: [],
  };
};

onMounted(async () => {
  try {
    const [used, root] = await Promise.all([
      api.equipmentOptions(),
      props.productId ? api.equipmentDetail(props.productId) : Promise.resolve(null),
    ]);
    options.value = used;
    if (!root) return;
    Object.assign(shared, { name: root.name, brand: root.brand, model: root.model, category: root.category, subcategory: root.subcategory ?? "", description: root.description ?? "" });
    attributes.value = (root.spec ?? []).map((row) => ({ key: seq++, ...row }));
    slug.value = root.slug ?? "";
    slugTouched.value = Boolean(root.slug);
    const variants = await Promise.all(root.variants.map((variant) => api.equipmentDetail(variant.id)));
    cards.value = [toCard(root), ...variants.map(toCard)];
  } catch (err) {
    formError.value = errorMessage(err);
  }
});

const addCard = () => {
  const [first] = cards.value;
  cards.value = [...cards.value, { ...blankCard(), rateType: first?.rateType ?? "DAILY", dailyRate: first?.dailyRate ?? "" }];
};
const removing = ref<number | null>(null);
const askRemove = (index: number) => {
  removing.value = index;
};
const removeCard = () => {
  const index = removing.value;
  removing.value = null;
  if (index === null) return;
  const card = cards.value[index];
  if (card?.id) removedIds.value = [...removedIds.value, card.id];
  cards.value = cards.value.filter((_, at) => at !== index);
};

const errorMessage = (err: unknown): string => {
  const data = (err as { data?: { message?: string | string[] } })?.data;
  const message = Array.isArray(data?.message) ? data.message[0] : data?.message;
  return message || t("common.error");
};

const sharedProblem = (): string => {
  if (!shared.name.trim() || !shared.brand.trim() || !shared.model.trim() || !shared.category.trim()) return "กรอกชื่อ ยี่ห้อ รุ่น และหมวดหมู่ให้ครบ";
  if (!isCleanText(shared.name)) return t("validation.badWords");
  if (!SLUG.test(slug.value)) return "ใส่ slug เป็นภาษาอังกฤษตัวเล็ก ตัวเลข และขีด -";
  if (attributes.value.some((row) => !row.name.trim() !== !row.value.trim())) return "คุณสมบัติแต่ละรายการต้องมีทั้งชื่อและค่า";
  if (new Set(cards.value.map((card) => card.sku.trim())).size < cards.value.length) return "รหัส SKU ของแต่ละสภาพต้องไม่ซ้ำกัน";
  return "";
};

const MAX_UPLOAD_BYTES = 90 * 1024 * 1024;

/**
 * Sends the whole product in one request: details, every condition and every new photo.
 * The API saves all of it or none of it, so a failed save leaves nothing half done.
 */
const buildRequest = () => {
  const files: File[] = [];
  const ref = (photo: FormPhoto) => {
    if (photo.id) return { image: photo.id };
    files.push(photo.file!);
    return { file: files.length - 1 };
  };
  const product = {
    name: shared.name.trim(), slug: slug.value, brand: shared.brand.trim(), model: shared.model.trim(),
    category: shared.category.trim(), subcategory: shared.subcategory.trim() || null, description: shared.description || null,
    spec: attributes.value.filter((row) => row.name.trim()).map((row) => ({ name: row.name.trim(), value: row.value.trim() })),
    conditions: cards.value.map((card) => ({
      ...(card.id ? { id: card.id } : {}),
      sku: card.sku.trim(), conditionPercent: Number(card.conditionPercent), rateType: card.rateType,
      dailyRate: Number(card.dailyRate), promoRate: card.promoRate === "" ? null : Number(card.promoRate),
      totalQty: Number(card.totalQty || 0),
      cover: card.cover[0] ? ref(card.cover[0]) : null,
      gallery: card.gallery.map(ref),
    })),
    removedConditionIds: removedIds.value,
  };
  const form = new FormData();
  form.append("product", JSON.stringify(product));
  for (const file of files) form.append("files", file);
  return { form, bytes: files.reduce((sum, file) => sum + file.size, 0) };
};

const save = async () => {
  tried.value = true;
  formError.value = sharedProblem();
  const broken = cards.value.findIndex((card) => conditionProblems(card).length > 0);
  if (!formError.value && broken >= 0) formError.value = `สภาพที่ ${broken + 1} ยังกรอกไม่ครบ`;
  const { form, bytes } = buildRequest();
  if (!formError.value && bytes > MAX_UPLOAD_BYTES) formError.value = "รูปใหม่รวมกันต้องไม่เกิน 90MB ต่อการบันทึก ลองลดจำนวนหรือขนาดรูป";
  if (formError.value) return;

  saving.value = true;
  try {
    const saved = await api.saveProduct(cards.value[0]?.id, form);
    toast.add({ title: t("catalog.saved"), color: "success", icon: "solar:check-circle-linear" });
    emit("saved", saved.id);
  } catch (err) {
    // Nothing was saved, so the form can be corrected and sent again as it is.
    formError.value = errorMessage(err);
  } finally {
    saving.value = false;
  }
};
</script>
