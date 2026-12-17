<template>
  <section class="space-y-6">
    <PageHeader title="หมวดและแพ็กเกจอุปกรณ์">
      <template #actions><UButton to="/catalog" variant="soft">กลับแคตตาล็อก</UButton></template>
    </PageHeader>
    <UCard>
      <div class="mb-3 flex justify-between gap-2">
        <h2 class="font-semibold">หมวดอุปกรณ์</h2>
        <UButton v-if="can('equipment', 'write')" size="sm" @click="editCategory()">เพิ่มหมวด</UButton>
      </div>
      <ErrorState v-if="categoriesError" message="โหลดหมวดไม่สำเร็จ" @retry="refreshCategories" />
      <ul v-else class="divide-y divide-default">
        <li v-for="row in categories" :key="row.id" class="flex items-center justify-between gap-3 py-2">
          <span>{{ row.name }} <span class="text-sm text-muted">{{ row.slug }}</span></span>
          <div v-if="can('equipment', 'write')" class="flex gap-2">
            <UButton size="sm" variant="soft" color="neutral" @click="editCategory(row)">แก้ไข</UButton>
            <UButton size="sm" variant="soft" color="error" icon="solar:trash-bin-trash-linear" @click="deletingCategory = row">ลบ</UButton>
          </div>
        </li>
      </ul>
    </UCard>
    <ConfirmDialog
      :open="Boolean(deletingCategory)"
      title="ลบหมวดอุปกรณ์"
      :message="deletingCategory ? `ลบหมวด ${deletingCategory.name}? ลบได้เฉพาะหมวดที่ไม่มีอุปกรณ์ใช้อยู่` : ''"
      :loading="saving"
      @confirm="removeCategory"
      @cancel="deletingCategory = undefined"
    />
    <UCard>
      <div class="mb-3 flex justify-between gap-2">
        <h2 class="font-semibold">แพ็กเกจอุปกรณ์</h2>
        <UButton v-if="can('equipment', 'write')" size="sm" @click="editKit()">เพิ่มแพ็กเกจ</UButton>
      </div>
      <ErrorState v-if="kitsError" message="โหลดแพ็กเกจไม่สำเร็จ" @retry="refreshKits" />
      <ul v-else class="divide-y divide-default">
        <li v-for="row in kits" :key="row.id" class="flex flex-wrap justify-between gap-3 py-3">
          <div>
            <h3 class="font-semibold">{{ row.name }}</h3>
            <p v-if="row.description" class="text-sm text-muted">{{ row.description }}</p>
            <p class="text-sm">{{ row.items.map(item => `${item.equipment.name} × ${item.quantity}`).join(" · ") }}</p>
            <p class="text-sm text-muted">
              พร้อมใช้ {{ availability(row) }} ชุด · {{ kitPrice(row) }}
            </p>
          </div>
          <UButton v-if="can('equipment', 'write')" size="sm" variant="soft" color="neutral" @click="editKit(row)">แก้ไข</UButton>
        </li>
      </ul>
      <p v-if="!kits.length && !kitsError" class="text-sm text-muted">ยังไม่มีแพ็กเกจอุปกรณ์</p>
    </UCard>

    <UModal :open="Boolean(category)" title="หมวดอุปกรณ์" @update:open="(isOpen) => { if (!isOpen) category = undefined; }">
      <template #body>
        <form v-if="category" class="space-y-3" @submit.prevent="save('categories')">
          <UAlert v-if="fault" color="error" :title="fault" />
          <UFormField label="ชื่อหมวด" required><UInput v-model="category.name" required maxlength="160" class="w-full" /></UFormField>
          <UFormField label="รหัสหมวด" required><UInput v-model="category.slug" required maxlength="80" placeholder="moving-head" class="w-full" /></UFormField>
          <UButton type="submit" :loading="saving">บันทึกหมวด</UButton>
        </form>
      </template>
    </UModal>
    <UModal :open="Boolean(kit)" title="แพ็กเกจอุปกรณ์" @update:open="(isOpen) => { if (!isOpen) kit = undefined; }">
      <template #body>
        <form v-if="kit" class="space-y-3" @submit.prevent="save('kits')">
          <UAlert v-if="fault" color="error" :title="fault" />
          <UFormField label="ชื่อแพ็กเกจ" required><UInput v-model="kit.name" required class="w-full" /></UFormField>
          <UFormField label="รายละเอียด"><UTextarea v-model="kit.description" class="w-full" /></UFormField>
          <div v-for="(entry, index) in kit.items" :key="entry.key" class="grid grid-cols-[1fr_5rem_auto] items-end gap-2">
            <UFormField label="รุ่นอุปกรณ์" required><USelect v-model="entry.equipmentId" :items="equipmentOptions" class="w-full" /></UFormField>
            <UFormField label="จำนวน" required><NumberInput v-model="entry.quantity" min="1" max="100000" required /></UFormField>
            <UButton variant="soft" color="error" :disabled="kit.items.length < 2" @click="kit.items.splice(index, 1)">นำออก</UButton>
          </div>
          <UButton variant="soft" :disabled="kit.items.length >= 50" @click="kit.items.push(emptyEntry())">เพิ่มอุปกรณ์</UButton>
          <UButton type="submit" :loading="saving">บันทึกแพ็กเกจ</UButton>
        </form>
      </template>
    </UModal>
  </section>
</template>

<script setup lang="ts">
interface CategoryRow { id: string; name: string; slug: string }
interface KitRow { id: string; name: string; description: string | null; items: {
  equipmentId: string; quantity: number; equipment: { name: string; availableQty: number; dailyRate: string; promoRate: string | null; rateType: "DAILY" | "FLAT" };
}[] }

useHead({ title: "หมวดและแพ็กเกจอุปกรณ์" });
const { can } = useCan();
const request = useRequestFetch();
const { formatMoney } = useFormat();
const { data: categories, error: categoriesError, refresh: refreshCategories } = await useFetch<CategoryRow[]>("/api/proxy/catalog/categories", { default: () => [] });
const { data: kits, error: kitsError, refresh: refreshKits } = await useFetch<KitRow[]>("/api/proxy/catalog/kits", { default: () => [] });
const { data: equipment } = await useFetch<{ items: { id: string; name: string; sku: string }[] }>("/api/proxy/equipment", { query: { pageSize: 100 } });
const equipmentOptions = computed(() => (equipment.value?.items ?? []).map(row => ({ value: row.id, label: `${row.name} (${row.sku})` })));
const category = ref<{ id?: string; name: string; slug: string }>();
let entryId = 0;
const emptyEntry = () => ({ key: entryId++, equipmentId: "", quantity: 1 });
const kit = ref<{ id?: string; name: string; description: string; items: ReturnType<typeof emptyEntry>[] }>();
const saving = ref(false);
const fault = ref("");

const editCategory = (row?: CategoryRow) => {
  fault.value = "";
  category.value = row ? { ...row } : { name: "", slug: "" };
};

const editKit = (row?: KitRow) => {
  fault.value = "";
  kit.value = row ? { ...row, description: row.description ?? "", items: row.items.map(item => ({
    key: entryId++, equipmentId: item.equipmentId, quantity: item.quantity,
  })) } : { name: "", description: "", items: [emptyEntry()] };
};

const save = async (kind: "categories" | "kits") => {
  const current = kind === "categories" ? category.value : kit.value;
  if (!current || saving.value) return;
  saving.value = true;
  fault.value = "";
  try {
    const data = kind === "categories" && category.value
      ? { name: category.value.name.trim(), slug: category.value.slug.trim() }
      : { name: kit.value?.name.trim(), description: kit.value?.description.trim() || null,
        items: kit.value?.items.map(item => ({ equipmentId: item.equipmentId, quantity: Number(item.quantity) })) };
    await request(`/api/proxy/catalog/${kind}${current.id ? `/${encodeURIComponent(current.id)}` : ""}`, {
      method: current.id ? "PATCH" : "POST", body: data,
    });
    category.value = undefined;
    kit.value = undefined;
    await (kind === "categories" ? refreshCategories() : refreshKits());
  } catch (cause) {
    const error = cause as { data?: { message?: string | string[] } };
    fault.value = Array.isArray(error.data?.message) ? error.data.message.join(" · ") : error.data?.message ?? "บันทึกไม่สำเร็จ";
  } finally {
    saving.value = false;
  }
};

const deletingCategory = ref<CategoryRow>();
const toast = useToast();
const removeCategory = async () => {
  const target = deletingCategory.value;
  if (!target || saving.value) return;
  saving.value = true;
  try {
    await request(`/api/proxy/catalog/categories/${encodeURIComponent(target.id)}`, { method: "DELETE" });
    toast.add({ title: `ลบหมวด ${target.name} แล้ว`, color: "success", icon: "solar:check-circle-linear" });
    deletingCategory.value = undefined;
    await refreshCategories();
  } catch (cause) {
    const error = cause as { data?: { message?: string | string[] } };
    const message = Array.isArray(error.data?.message) ? error.data.message.join(" · ") : error.data?.message ?? "ลบหมวดไม่สำเร็จ";
    toast.add({ title: message, color: "error", icon: "solar:danger-triangle-linear" });
  } finally {
    saving.value = false;
  }
};

/** Per-day items and flat-priced items are summed apart, since a flat price is not multiplied by days. */
const kitPrice = (row: KitRow) => {
  const sum = (type: "DAILY" | "FLAT") => row.items
    .filter((item) => item.equipment.rateType === type)
    .reduce((total, item) => total + Number(item.equipment.promoRate ?? item.equipment.dailyRate) * item.quantity, 0);
  const parts = [];
  if (row.items.some((item) => item.equipment.rateType !== "FLAT")) parts.push(`${formatMoney(sum("DAILY"))} ต่อวัน`);
  if (row.items.some((item) => item.equipment.rateType === "FLAT")) parts.push(`${formatMoney(sum("FLAT"))} เหมาจ่าย`);
  return parts.join(" + ");
};

const availability = (row: KitRow) => {
  return Math.min(...row.items.map(item => Math.floor(item.equipment.availableQty / item.quantity)));
};
</script>
