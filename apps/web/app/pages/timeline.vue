<template>
  <div class="space-y-5">
    <PageHeader title="ไทม์ไลน์ความพร้อมอุปกรณ์" subtitle="แถบ = ช่วงที่มีการจอง พร้อมจำนวนที่ยังว่าง · ช่องเปล่า = ว่างครบทุกชิ้น" />
    <UAlert v-if="data && !data.complete" color="warning" title="มีการจองหรืออุปกรณ์มากกว่า 1,000 รายการ ตัวเลขว่างอาจไม่ครบ" />
    <ErrorState v-if="error" message="โหลดไทม์ไลน์ไม่สำเร็จ" @retry="refresh()" />
    <ScheduleView
      v-else :schedule="schedule" title="ความพร้อมอุปกรณ์" :rows="rows" :items="items" :groups="groups" :active-filters="Number(category !== 'ALL')"
      empty-text="อุปกรณ์ว่างครบทุกชิ้นในช่วงนี้" @open="opened = $event" @reset="category = 'ALL'"
    >
      <template #filters><USelect v-model="category" :items="categories" aria-label="หมวดหมู่" class="w-full" /></template>
    </ScheduleView>
    <UModal :open="Boolean(detail)" :title="detail?.item.name" @update:open="(open) => { if (!open) opened = ''; }">
      <template #body><StockSpanDetail v-if="detail" :title="period(detail.span)" :state="`${state(detail.span.free)} จาก ${detail.capacity} ชิ้น`" :bookings="detail.span.bookings" /></template>
    </UModal>
  </div>
</template>

<script setup lang="ts">
import type { Equipment, Rental } from "~/types/api";
import type { ScheduleItem } from "~/types/schedule";

useHead({ title: "ไทม์ไลน์ความพร้อมอุปกรณ์" });
const request = useRequestFetch();

const { data, error, refresh } = await useAsyncData("timeline", async () => {
  const [equipment, reserved, out] = await Promise.all([
    fetchAll<Equipment>(request, "equipment"), fetchAll<Rental>(request, "rentals", { status: "RESERVED" }), fetchAll<Rental>(request, "rentals", { status: "OUT" }),
  ]);
  return { equipment: equipment.items, bookings: [...reserved.items, ...out.items], complete: equipment.complete && reserved.complete && out.complete };
});

const groups = [
  { key: "free", label: "มีจอง ยังว่าง", tone: "bg-primary text-white" }, { key: "low", label: "เหลือน้อย (ไม่เกิน 25%)", tone: "bg-warning text-[#2b2800]" },
  { key: "none", label: "หมด / ไม่พอ", tone: "bg-[#c92a2a] text-white" },
];
const schedule = useSchedule("equipment", groups, { layout: "timeline", range: "fortnight", emptyRows: false });
/** Every day on the screen, so a span keeps its place whatever the layout. */
const days = schedule.shown;

const category = ref("ALL");
const categories = computed(() => [{ label: "ทุกหมวด", value: "ALL" },
  ...[...new Set(data.value?.equipment.map((item) => item.category).filter(Boolean))].sort().map((value) => ({ label: value, value }))]);

const stock = computed(() => (data.value?.equipment ?? []).filter((item) => category.value === "ALL" || item.category === category.value).map((item) => {
  const own = (data.value?.bookings ?? []).filter((booking) => booking.equipmentId === item.id);
  // availableQty already leaves out units in repair; add back what is only out on a job.
  const capacity = ["MAINTENANCE", "RETIRED"].includes(item.status) ? 0
    : item.availableQty + own.filter((booking) => booking.status === "OUT").reduce((sum, booking) => sum + booking.qty, 0);
  return { item, capacity, spans: stockSpans(days.value, capacity, own) };
}));
const rows = computed(() => stock.value.map(({ item, capacity }) => ({ id: item.id, label: item.name, sub: `${item.sku} · ใช้ได้ ${capacity} ชิ้น`, to: `/catalog/${item.id}` })));

const shortDay = new Intl.DateTimeFormat("th-TH", { day: "numeric", month: "short", timeZone: "UTC" });
const state = (free: number) => free < 0 ? `ขาด ${-free}` : free === 0 ? "หมด" : `ว่าง ${free}`;
const bounds = (span: StockSpan) => [days.value[span.from] ?? "", days.value[span.from + span.days - 1] ?? ""] as const;
const period = (span: StockSpan) => {
  const [from, to] = bounds(span);
  return from === to ? shortDay.format(dayFrom(from)) : `${shortDay.format(dayFrom(from))} – ${shortDay.format(dayFrom(to))}`;
};
const spans = computed(() => stock.value.flatMap(({ item, capacity, spans: own }) => own.map((span) => ({ id: `${item.id}:${bounds(span)[0]}`, item, capacity, span }))));
const items = computed<ScheduleItem[]>(() => spans.value.map(({ id, item, capacity, span }) => {
  const [from, to] = bounds(span);
  return {
    id, rowId: item.id, startDate: `${from}T12:00:00+07:00`, endDate: `${to}T12:00:00+07:00`, label: state(span.free), short: String(span.free), full: `${item.name} · ${state(span.free)}`,
    group: span.free <= 0 ? "none" : span.free <= capacity * 0.25 ? "low" : "free",
    hint: `${period(span)} · ${span.bookings.map((booking) => booking.project?.name).filter(Boolean).join(", ")}`,
  };
}));
const opened = ref("");
const detail = computed(() => spans.value.find(({ id }) => id === opened.value));
</script>
