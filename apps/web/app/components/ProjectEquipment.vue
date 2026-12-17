<template>
  <div class="grid items-start gap-4" :class="canBook && 'lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]'">
    <section v-if="canBook" class="panel">
      <div class="space-y-2 border-b border-default p-4">
        <h2 class="font-semibold text-highlighted">เพิ่มอุปกรณ์</h2>
        <UInput v-model="search" icon="solar:magnifier-linear" placeholder="ชื่อ SKU หรือยี่ห้อ" aria-label="ค้นหาอุปกรณ์" class="w-full" />
        <USelect v-model="category" :items="categories" aria-label="หมวด" class="w-full" />
      </div>
      <ErrorState v-if="error" message="โหลดอุปกรณ์ไม่สำเร็จ" @retry="refresh()" />
      <p v-else-if="!catalogue.items.length" class="p-6 text-center text-sm text-muted">{{ status === "pending" ? "กำลังค้นหา…" : "ไม่พบอุปกรณ์" }}</p>
      <ul v-else class="divide-y divide-default" :class="status === 'pending' && 'opacity-60'">
        <li v-for="item in catalogue.items" :key="item.id" class="flex items-center gap-2 p-3">
          <div class="min-w-0 flex-1">
            <p class="text-sm font-medium leading-snug">{{ item.name }}<span v-if="item.conditionPercent != null" class="ml-1 text-xs font-normal text-muted">สภาพ {{ item.conditionPercent }}%</span></p>
            <p class="text-xs text-muted"><b :class="item.free ? 'text-success' : 'text-error'">ว่าง {{ item.free }}</b> / {{ item.total }} · <PriceTag :daily-rate="item.dailyRate" :promo-rate="item.promoRate" :rate-type="item.rateType" /></p>
          </div>
          <NumberInput :model-value="amounts[item.id] ?? '1'" min="1" :max="item.free" step="1" :aria-label="`จำนวน ${item.name}`" class="w-16 shrink-0" :disabled="!item.free" @update:model-value="amounts[item.id] = String($event)" />
          <UButton icon="solar:add-linear" :aria-label="`เพิ่ม ${item.name}`" :disabled="!item.free" :loading="busy === item.id" @click="add(item)" />
        </li>
      </ul>
      <div v-if="catalogue.total > catalogue.pageSize" class="px-4 pb-4"><PaginationBar v-model:page="page" :page-size="catalogue.pageSize" :total="catalogue.total" /></div>
    </section>

    <section class="panel">
      <div class="flex flex-wrap items-center gap-2 border-b border-default p-4">
        <h2 class="mr-auto font-semibold text-highlighted">อุปกรณ์ในโปรเจกต์ <span class="font-normal text-muted">({{ rows.length }} รายการ)</span></h2>
        <UButton v-if="canBook" to="/rentals/kits" variant="soft" color="neutral" icon="solar:box-linear">จองทั้งแพ็กเกจ</UButton>
        <UButton v-if="rows.length" variant="soft" color="neutral" icon="solar:clipboard-check-linear" @click="view(`projects/${project.id}/checklist/pdf`, `ใบเช็กอุปกรณ์ ${project.code}`)">ใบเช็กอุปกรณ์</UButton>
        <UButton v-if="rows.length && can('rentals', 'write')" icon="solar:document-add-linear" :loading="busy === 'quote'" @click="quote">สร้างใบเสนอราคา</UButton>
      </div>
      <EmptyState v-if="!rows.length" title="ยังไม่มีอุปกรณ์" description="เลือกจากรายการด้านข้าง ระบบแสดงเฉพาะจำนวนที่ว่างในวันของโปรเจกต์นี้" class="border-0" />
      <template v-else>
        <table v-stack class="stack-table w-full text-sm">
          <thead><tr class="border-b border-default bg-muted text-left text-xs text-muted"><th class="px-4 py-2.5 font-medium">อุปกรณ์</th><th class="px-3 py-2.5 font-medium">จำนวน</th><th class="px-3 py-2.5 font-medium">ราคา</th><th class="px-3 py-2.5 text-right font-medium">รวม</th><th class="px-3 py-2.5"><span class="sr-only">จัดการ</span></th></tr></thead>
          <tbody class="divide-y divide-default">
            <tr v-for="row in rows" :key="row.id">
              <td class="px-4 py-2.5"><p class="font-medium">{{ row.equipment.name }}</p><p class="text-xs text-muted">{{ formatDate(row.startDate) }} – {{ formatDate(row.endDate) }}</p></td>
              <td class="px-3 py-2.5">
                <NumberInput v-if="row.status === 'RESERVED' && can('rentals', 'write')" :model-value="String(row.qty)" min="1" step="1" :aria-label="`จำนวน ${row.equipment.name} ที่จอง`" class="w-20" @change="(event: Event) => setQuantity(row, event)" />
                <template v-else>{{ row.qty }}</template>
              </td>
              <td class="px-3 py-2.5 text-xs tabular-nums"><template v-if="row.price">{{ formatMoney(row.price.dailyRate) }}{{ row.price.rateType === "FLAT" ? " เหมาจ่าย" : ` × ${row.price.multiplier}` }}<span class="block text-muted">{{ row.price.days }} วัน<template v-if="row.price.discountPercent"> · ลด {{ row.price.discountPercent }}%</template></span></template></td>
              <td class="px-3 py-2.5 text-right font-semibold tabular-nums">{{ row.price ? formatMoney(row.price.unitPrice * row.qty * (100 - row.price.discountPercent) / 100) : "—" }}</td>
              <td class="px-3 py-1.5 text-right">
                <UButton v-if="row.status === 'RESERVED' && can('rentals', 'write')" variant="ghost" color="error" icon="solar:trash-bin-minimalistic-linear" :aria-label="`เอา ${row.equipment.name} ออก`" :loading="busy === row.id" @click="remove(row)" />
                <StatusBadge v-else :status="row.status" kind="rental" />
              </td>
            </tr>
          </tbody>
        </table>
        <p v-if="pricing" class="flex items-baseline justify-between gap-3 border-t border-default p-4"><span class="text-sm text-muted">รวมตามราคาตั้ง (รวม VAT แล้ว)</span><b class="text-xl text-primary tabular-nums">{{ formatMoney(pricing.total) }}</b></p>
      </template>
    </section>
  </div>
</template>

<script setup lang="ts">
import { rentalDays } from "@rentflow/shared";
import type { Category, Money, Paginated, ProjectDetail, ProjectPricing, RateType, Reservation } from "~/types/api";

interface Pick { id: string; sku: string; name: string; dailyRate: Money; promoRate: Money | null; rateType: RateType; conditionPercent: number | null; total: number; free: number }

const props = defineProps<{ project: ProjectDetail }>();
const emit = defineEmits<{ changed: []; quoted: [] }>();
const { can } = useCan();
const { formatMoney, formatDate } = useFormat();
const { busy, run } = useAction();
const { view } = useDocument();
const base = `/api/proxy/projects/${props.project.id}`;
const canBook = computed(() => can("rentals", "write") && can("equipment") && !["CANCELLED", "COMPLETED"].includes(props.project.status));

const search = ref("");
const term = useDebounced(search);
const category = ref("ALL");
const page = ref(1);
watch([term, category], () => { page.value = 1; });
const { data: categoryList } = await useFetch<Category[]>("/api/proxy/catalog/categories", { default: () => [], immediate: can("equipment") });
const categories = computed(() => [{ label: "ทุกหมวด", value: "ALL" }, ...categoryList.value.map((item) => ({ label: item.name, value: item.slug }))]);
const { data: catalogue, status, error, refresh } = await useFetch<Paginated<Pick>>(`${base}/equipment`, {
  query: computed(() => ({ search: term.value || undefined, category: category.value === "ALL" ? undefined : category.value, page: page.value })),
  default: () => ({ items: [], total: 0, page: 1, pageSize: 10 }), immediate: canBook.value,
});
const { data: pricing, refresh: reprice } = await useFetch<ProjectPricing>(`${base}/pricing`);

const rows = computed(() => props.project.reservations.filter((row) => row.status !== "CANCELLED").map((row) => ({
  ...row, price: pricing.value?.lines.find((line) => line.equipmentId === row.equipmentId && line.days === rentalDays(row.startDate, row.endDate)),
})));
const changed = async () => {
  emit("changed");
  await Promise.all([refresh(), reprice()]);
};

const amounts = reactive<Record<string, string>>({});
const add = async (item: Pick) => {
  const qty = Number(amounts[item.id] ?? 1);
  const { startDate, endDate } = props.project;
  // Adding more of the same raises the booking instead of listing the item twice.
  const same = props.project.reservations.find((row) => row.status === "RESERVED" && row.equipmentId === item.id && row.startDate === startDate && row.endDate === endDate);
  const done = await run(item.id, () => same
    ? $fetch(`/api/proxy/rentals/${same.id}`, { method: "PATCH", body: { qty: same.qty + qty } })
    : $fetch("/api/proxy/rentals", { method: "POST", body: { projectId: props.project.id, equipmentId: item.id, qty, startDate, endDate } }), `เพิ่ม ${item.name} แล้ว`);
  if (!done) return;
  amounts[item.id] = "1";
  await changed();
};
const setQuantity = async (row: Reservation, event: Event) => {
  const input = event.target as HTMLInputElement;
  const qty = Number(input.value);
  if (qty === row.qty) return;
  if (await run(row.id, () => $fetch(`/api/proxy/rentals/${row.id}`, { method: "PATCH", body: { qty } }), "แก้จำนวนแล้ว")) await changed();
  else input.value = String(row.qty);
};
const remove = async (row: Reservation) => {
  if (await run(row.id, () => $fetch(`/api/proxy/rentals/${row.id}/cancel`, { method: "POST" }), `เอา ${row.equipment.name} ออกแล้ว`)) await changed();
};
const quote = async () => {
  if (await run("quote", () => $fetch(`/api/proxy/rentals/quotations/from-project/${props.project.id}`, { method: "POST" }), "สร้างใบเสนอราคาฉบับร่างแล้ว")) emit("quoted");
};
</script>
