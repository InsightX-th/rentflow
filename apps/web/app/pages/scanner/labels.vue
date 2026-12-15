<template>
  <div class="space-y-5">
    <PageHeader title="พิมพ์ฉลาก QR / บาร์โค้ด" subtitle="สติกเกอร์ A4 · 3 × 8 ดวง (70 × 36 มม.) · QR กับบาร์โค้ดเป็นรหัสเดียวกัน">
      <template #actions>
        <UButton to="/scanner" variant="ghost" color="neutral" icon="solar:arrow-left-linear">สแกนเนอร์</UButton>
        <UButton icon="solar:printer-linear" :disabled="!printable.length" @click="print">พิมพ์ {{ printable.length }} ดวง</UButton>
      </template>
    </PageHeader>

    <ErrorState v-if="error" message="โหลดรายการอุปกรณ์รายชิ้นไม่สำเร็จ" @retry="refresh()" />
    <div v-else class="grid grid-cols-1 items-start gap-5 lg:grid-cols-[20rem_minmax(0,1fr)] print:block">
      <section class="panel overflow-hidden print:hidden">
        <div class="space-y-3 border-b border-default p-4">
          <p class="font-semibold text-highlighted">เลือกอุปกรณ์ <span class="text-sm font-normal text-muted">{{ printable.length }} / {{ units.length }} ชิ้น</span></p>
          <UInput v-model="search" icon="solar:magnifier-linear" placeholder="รหัส, Serial, ชื่อ" aria-label="ค้นหา" class="w-full" />
          <USelect v-model="equipmentId" :items="equipmentItems" aria-label="อุปกรณ์" class="w-full" />
          <USelect v-model="warehouseId" :items="warehouseItems" aria-label="คลัง" class="w-full" />
          <UCheckbox v-model="withRetired" label="รวมชิ้นที่ปลดระวาง" />
          <UAlert v-if="missing" color="warning" :title="`${missing} ชิ้นยังไม่มีรหัส`">
            <template #description>
              <UButton v-if="equipmentId !== 'ALL' && can('inventory', 'write')" size="sm" :loading="generating" @click="generate">สร้างรหัสให้ทุกชิ้นของรุ่นนี้</UButton>
              <span v-else>ใช้ Serial แทนให้ก่อน เลือกทีละรุ่นเพื่อสร้างรหัส</span>
            </template>
          </UAlert>
        </div>
        <div class="max-h-[50vh] divide-y divide-default overflow-y-auto">
          <UCheckbox class="px-4 py-3" :model-value="allSelected" label="เลือกทั้งหมดในรายการ" @update:model-value="toggleAll" />
          <UCheckbox
            v-for="unit in filtered"
            :key="unit.id"
            class="px-4 py-2.5"
            :model-value="!excluded.has(unit.id)"
            :label="unitCode(unit)"
            :description="unit.equipment.name"
            @update:model-value="toggle(unit.id)"
          />
        </div>
      </section>

      <div>
        <EmptyState v-if="!printable.length" title="ยังไม่ได้เลือกชิ้นที่จะพิมพ์" class="print:hidden" />
        <p v-else class="mb-2 text-sm text-muted print:hidden">{{ Math.ceil(printable.length / 24) }} แผ่น · {{ printable.length }} ดวง<span v-if="printable.length > shown.length"> · แสดงตัวอย่าง {{ shown.length }} ดวงแรก</span></p>
        <div class="overflow-x-auto rounded-xl print:overflow-visible">
          <div class="label-sheet"><UnitLabel v-for="unit in shown" :key="unit.id" :unit="unit" :company="brand?.name" /></div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
interface LabelUnit extends CodedUnit { id: string; status: string; equipment: { id: string; name: string; sku: string }; warehouse: { id: string; name: string } | null }

useHead({ title: "พิมพ์ฉลาก QR / บาร์โค้ด" });
const { can } = useCan();
const route = useRoute();
const toast = useToast();
const { data: brand } = useNuxtData<{ name: string }>("brand");

const { data: units, error, refresh } = await useFetch<LabelUnit[]>("/api/proxy/inventory/units/labels", { default: () => [] });

const search = ref("");
const equipmentId = ref(typeof route.query.equipment === "string" ? route.query.equipment : "ALL");
const warehouseId = ref("ALL");
const withRetired = ref(false);
const onlyUnit = typeof route.query.unit === "string" ? route.query.unit : "";
const excluded = ref(new Set(onlyUnit ? units.value.filter((unit) => unit.id !== onlyUnit).map((unit) => unit.id) : []));

const options = (label: string, rows: { id: string; name: string }[]) => [
  { label, value: "ALL" }, ...[...new Map(rows.map((row) => [row.id, { label: row.name, value: row.id }])).values()],
];
const equipmentItems = computed(() => options("ทุกรุ่น", units.value.map((unit) => unit.equipment)));
const warehouseItems = computed(() => options("ทุกคลัง", units.value.flatMap((unit) => unit.warehouse ?? [])));

const filtered = computed(() => {
  const query = search.value.trim().toLowerCase();
  return units.value.filter((unit) =>
    (equipmentId.value === "ALL" || unit.equipment.id === equipmentId.value) &&
    (warehouseId.value === "ALL" || unit.warehouse?.id === warehouseId.value) &&
    (withRetired.value || unit.status !== "RETIRED") &&
    (!query || [unitCode(unit), unit.serialNumber, unit.equipment.name, unit.equipment.sku].some((text) => text.toLowerCase().includes(query))));
});
const printable = computed(() => filtered.value.filter((unit) => !excluded.value.has(unit.id) && isScannable(unitCode(unit))));
const missing = computed(() => filtered.value.filter((unit) => !unit.qrCode).length);
const allSelected = computed(() => filtered.value.every((unit) => !excluded.value.has(unit.id)));

const toggle = (id: string) => {
  const next = new Set(excluded.value);
  if (!next.delete(id)) next.add(id);
  excluded.value = next;
};
const toggleAll = () => {
  const next = new Set(excluded.value);
  const select = !allSelected.value;
  for (const { id } of filtered.value) { if (select) next.delete(id); else next.add(id); }
  excluded.value = next;
};

/** Drawing hundreds of symbols is slow, so preview three sheets and draw the rest for printing. */
const printing = ref(false);
const shown = computed(() => printing.value ? printable.value : printable.value.slice(0, 72));
const print = async () => {
  printing.value = true;
  await nextTick();
  window.print();
  printing.value = false;
};

const generating = ref(false);
const generate = async () => {
  generating.value = true;
  try {
    const { updated } = await $fetch<{ updated: number }>("/api/proxy/inventory/units/generate-codes", { method: "POST", body: { equipmentId: equipmentId.value } });
    await refresh();
    toast.add({ title: `สร้างรหัสแล้ว ${updated} ชิ้น`, color: "success" });
  } catch {
    toast.add({ title: "สร้างรหัสไม่สำเร็จ กรุณาลองใหม่", color: "error" });
  } finally {
    generating.value = false;
  }
};
</script>

<style>
.label-sheet { display: grid; grid-template-columns: repeat(3, 70mm); width: 210mm; background: white; }
.label-sheet > * { outline: 1px dashed #c9cfdd; outline-offset: -0.5px; }
@media print {
  /* 8 rows × 36mm = 288mm; the sticker sheet leaves 4.5mm above and below. */
  @page { size: A4; margin: 4.5mm 0; }
  .label-sheet > * { outline: 0; }
}
</style>
