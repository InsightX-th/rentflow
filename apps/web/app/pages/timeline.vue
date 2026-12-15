<template>
  <div class="space-y-5">
    <PageHeader title="ไทม์ไลน์ความพร้อมอุปกรณ์" subtitle="แถบ = ช่วงที่มีการจอง พร้อมจำนวนที่ยังว่าง · ช่องเปล่า = ว่างครบทุกชิ้น" />

    <div class="grid gap-2 sm:flex sm:flex-wrap sm:items-center">
      <UInput v-model="search" icon="solar:magnifier-linear" placeholder="ค้นหาอุปกรณ์…" aria-label="ค้นหาอุปกรณ์" class="w-full sm:w-60" />
      <USelect v-model="category" :items="categories" aria-label="หมวดหมู่" class="min-w-40 flex-1 sm:flex-none" />
      <UCheckbox v-model="showAll" label="แสดงที่ไม่มีการจองด้วย" />
      <DateRangeFilter v-model:from="rangeFrom" v-model:to="rangeTo" label="เลือกช่วงวัน" />
      <div class="flex w-full items-center gap-2 sm:ml-auto sm:w-auto">
        <UTabs v-model="length" :items="lengths" :content="false" class="mr-auto w-52" />
        <UButton variant="outline" color="neutral" icon="solar:alt-arrow-left-linear" aria-label="ช่วงก่อน" @click="move(-1)" />
        <UButton variant="outline" color="neutral" @click="rangeFrom = ''; rangeTo = ''; start = today">วันนี้</UButton>
        <UButton variant="outline" color="neutral" icon="solar:alt-arrow-right-linear" aria-label="ช่วงถัดไป" @click="move(1)" />
      </div>
    </div>

    <p class="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
      <span v-for="item in legend" :key="item.label" class="flex items-center gap-1.5"><i class="size-3 rounded" :class="item.tone" />{{ item.label }}</span>
    </p>
    <UAlert v-if="truncated" color="warning" title="มีการจองหรืออุปกรณ์มากกว่า 100 รายการ ตัวเลขว่างอาจไม่ครบ" />

    <ErrorState v-if="error" message="โหลดไทม์ไลน์ไม่สำเร็จ" @retry="refresh()" />
    <EmptyState v-else-if="!rows.length" :title="showAll || search ? 'ไม่พบอุปกรณ์ตามตัวกรอง' : 'อุปกรณ์ว่างครบทุกชิ้นในช่วงนี้'" />

    <template v-else>
      <div class="panel hidden overflow-x-auto md:block">
        <div :style="{ minWidth: `${16 + days.length * 2.6}rem` }">
          <div class="grid grid-cols-[16rem_1fr] border-b border-default bg-muted">
            <span class="self-end px-4 pb-2 text-sm font-medium text-muted">{{ rows.length }} รายการ</span>
            <div>
              <div class="flex border-b border-default"><span v-for="month in months" :key="month.label" class="truncate border-l border-default px-2 py-1 text-xs font-semibold" :style="{ width: `${month.days / days.length * 100}%` }">{{ month.label }}</span></div>
              <div class="grid" :style="columns">
                <span v-for="key in days" :key="key" class="border-l border-default py-1.5 text-center" :class="key === today ? 'bg-primary text-white' : isWeekend(key) && 'bg-accented'">
                  <span class="block text-xs opacity-80">{{ weekday.format(dayFrom(key)) }}</span><b class="tabular-nums">{{ Number(key.slice(8)) }}</b>
                </span>
              </div>
            </div>
          </div>
          <div v-for="row in rows" :key="row.item.id" class="grid grid-cols-[16rem_1fr] border-b border-default last:border-0">
            <NuxtLink :to="`/catalog/${row.item.id}`" class="min-w-0 px-4 py-2.5 hover:bg-muted">
              <span class="line-clamp-2 text-sm font-semibold leading-snug text-highlighted">{{ row.item.name }}</span>
              <span class="text-xs text-muted"><span class="font-mono">{{ row.item.sku }}</span> · ใช้ได้ {{ row.capacity }} ชิ้น</span>
            </NuxtLink>
            <div class="relative">
              <div class="absolute inset-0 grid" :style="columns" aria-hidden="true"><i v-for="key in days" :key="key" class="border-l border-muted" :class="key === today ? 'bg-primary/8' : isWeekend(key) && 'bg-muted'" /></div>
              <div class="relative grid h-full items-center" :style="columns">
                <UPopover v-for="span in row.spans" :key="span.from">
                  <button type="button" class="mx-0.5 h-9 min-w-0 truncate rounded-lg px-1 text-sm font-bold tabular-nums hover:brightness-110" :class="tone(span.free, row.capacity)" :style="{ gridColumn: `${span.from + 1} / span ${span.days}`, gridRow: 1 }" :aria-label="`${row.item.name} ${period(span)} ${state(span.free)}`">
                    {{ span.days > 1 || count <= 7 ? state(span.free) : span.free }}
                  </button>
                  <template #content><StockSpanDetail :title="period(span)" :state="`${state(span.free)} จาก ${row.capacity} ชิ้น`" :bookings="span.bookings" /></template>
                </UPopover>
              </div>
            </div>
          </div>
        </div>
      </div>

      <ul class="space-y-3 md:hidden">
        <li v-for="row in rows" :key="row.item.id" class="panel p-4">
          <NuxtLink :to="`/catalog/${row.item.id}`" class="font-semibold text-highlighted">{{ row.item.name }}</NuxtLink>
          <p class="text-xs text-muted">{{ row.item.sku }} · ใช้ได้ {{ row.capacity }} ชิ้น</p>
          <p v-if="!row.spans.length" class="mt-2 text-sm text-success">ว่างครบทุกชิ้นตลอดช่วง</p>
          <div v-for="span in row.spans" :key="span.from" class="mt-2 flex items-center gap-3 text-sm">
            <span class="w-20 shrink-0 rounded-lg py-1.5 text-center font-bold" :class="tone(span.free, row.capacity)">{{ state(span.free) }}</span>
            <span class="min-w-0"><b class="block">{{ period(span) }}</b><span class="block truncate text-xs text-muted">{{ span.bookings.map((booking) => booking.project?.name).filter(Boolean).join(", ") }}</span></span>
          </div>
        </li>
      </ul>
    </template>
  </div>
</template>

<script setup lang="ts">
import type { Equipment, Paginated, Rental } from "~/types/api";

useHead({ title: "ไทม์ไลน์ความพร้อมอุปกรณ์" });
const request = useRequestFetch();

const { data, error, refresh } = await useAsyncData("timeline", async () => {
  const list = <T,>(path: string, status?: string) => request<Paginated<T>>(`/api/proxy/${path}`, { query: { pageSize: 100, status } });
  const [equipment, reserved, out] = await Promise.all([list<Equipment>("equipment"), list<Rental>("rentals", "RESERVED"), list<Rental>("rentals", "OUT")]);
  return { equipment, reserved, out };
});
const truncated = computed(() => Object.values(data.value ?? {}).some((page) => page.total > page.items.length));

const today = dayKey(new Date());
const start = ref(today);
const length = ref("14");
const lengths = [{ label: "7 วัน", value: "7" }, { label: "14 วัน", value: "14" }, { label: "30 วัน", value: "30" }];
/** A range picked on the calendar replaces the 7/14/30-day window (62 days at most, to stay readable). */
const rangeFrom = ref("");
const rangeTo = ref("");
const count = computed(() => rangeFrom.value ? Math.min(62, daySpan(rangeFrom.value, rangeTo.value) + 1) : Number(length.value));
const days = computed(() => Array.from({ length: count.value }, (_, index) => addDays(rangeFrom.value || start.value, index)));
watch(length, () => { rangeFrom.value = ""; rangeTo.value = ""; });
const move = (direction: 1 | -1) => {
  const step = count.value * direction;
  if (!rangeFrom.value) { start.value = addDays(start.value, step); return; }
  rangeFrom.value = addDays(rangeFrom.value, step);
  rangeTo.value = addDays(rangeTo.value, step);
};
const columns = computed(() => ({ gridTemplateColumns: `repeat(${days.value.length}, minmax(0, 1fr))` }));

const weekday = new Intl.DateTimeFormat("th-TH", { weekday: "short", timeZone: "UTC" });
const monthName = new Intl.DateTimeFormat("th-TH", { month: "long", year: "numeric", timeZone: "UTC" });
const shortDay = new Intl.DateTimeFormat("th-TH", { day: "numeric", month: "short", timeZone: "UTC" });
const isWeekend = (key: string) => [0, 6].includes(dayFrom(key).getUTCDay());
const months = computed(() => Object.entries(Object.groupBy(days.value, (key) => monthName.format(dayFrom(key)))).map(([label, keys]) => ({ label, days: keys?.length ?? 0 })));

const search = ref("");
const category = ref("ALL");
const showAll = ref(false);
const categories = computed(() => [{ label: "ทุกหมวด", value: "ALL" },
  ...[...new Set(data.value?.equipment.items.map((item) => item.category).filter(Boolean))].sort().map((value) => ({ label: value, value }))]);

const rows = computed(() => {
  const query = search.value.trim().toLowerCase();
  const bookings = [...(data.value?.reserved.items ?? []), ...(data.value?.out.items ?? [])];
  return (data.value?.equipment.items ?? [])
    .filter((item) => (category.value === "ALL" || item.category === category.value) &&
      (!query || `${item.name} ${item.sku} ${item.brand}`.toLowerCase().includes(query)))
    .map((item) => {
      const own = bookings.filter((booking) => booking.equipmentId === item.id);
      // availableQty already leaves out units in repair; add back what is only out on a job.
      const capacity = ["MAINTENANCE", "RETIRED"].includes(item.status) ? 0
        : item.availableQty + own.filter((booking) => booking.status === "OUT").reduce((sum, booking) => sum + booking.qty, 0);
      return { item, capacity, spans: stockSpans(days.value, capacity, own) };
    })
    .filter((row) => showAll.value || row.spans.length);
});

const state = (free: number) => free < 0 ? `ขาด ${-free}` : free === 0 ? "หมด" : `ว่าง ${free}`;
const tones = { free: "bg-primary text-white", low: "bg-warning text-[#2b2800]", none: "bg-[#c92a2a] text-white" };
const tone = (free: number, capacity: number) => free <= 0 ? tones.none : free <= capacity * 0.25 ? tones.low : tones.free;
const legend = [{ label: "มีจอง ยังว่าง", tone: tones.free }, { label: "เหลือน้อย (ไม่เกิน 25%)", tone: tones.low }, { label: "หมด / ไม่พอ", tone: tones.none }];
const period = (span: StockSpan) => {
  const [from = "", to = ""] = [days.value[span.from], days.value[span.from + span.days - 1]];
  return from === to ? shortDay.format(dayFrom(from)) : `${shortDay.format(dayFrom(from))} – ${shortDay.format(dayFrom(to))}`;
};
</script>
