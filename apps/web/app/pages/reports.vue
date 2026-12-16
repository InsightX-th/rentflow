<template>
  <div class="space-y-5">
    <PageHeader title="วิเคราะห์และรายงาน" :subtitle="`${active.label} · ${active.snapshot ? 'ข้อมูล ณ ตอนนี้' : rangeText}`">
      <template #actions>
        <UButton variant="outline" color="neutral" icon="solar:printer-linear" :disabled="!data" @click="print">พิมพ์</UButton>
        <UButton variant="soft" icon="solar:download-linear" :disabled="!data?.rows.length" @click="download">ส่งออก CSV</UButton>
      </template>
    </PageHeader>

    <div class="grid items-start gap-5 lg:grid-cols-[14rem_minmax(0,1fr)] print:block">
      <nav class="panel hidden p-2 lg:block print:hidden" aria-label="รายงาน">
        <NuxtLink v-for="item in reports" :key="item.value" :to="{ query: { ...route.query, report: item.value } }" class="flex min-h-10 items-center gap-2.5 rounded-lg px-3 text-sm" :class="item.value === active.value ? 'bg-primary font-medium text-white' : 'hover:bg-muted'" :aria-current="item.value === active.value ? 'page' : undefined"><UIcon :name="item.icon" class="size-4.5 shrink-0" />{{ item.label }}</NuxtLink>
      </nav>
      <USelect :model-value="active.value" :items="reports" size="lg" aria-label="รายงาน" class="w-full lg:hidden print:hidden" @update:model-value="(value) => navigateTo({ query: { ...route.query, report: value } })" />

      <div class="min-w-0 space-y-4">
        <div v-if="!active.snapshot" class="flex flex-wrap items-center gap-2 print:hidden">
          <UButton v-for="preset in presets" :key="preset.days" :variant="from === preset.from && to === today ? 'solid' : 'soft'" :color="from === preset.from && to === today ? 'primary' : 'neutral'" @click="from = preset.from; to = today">{{ preset.label }}</UButton>
          <DateRangeFilter v-model:from="from" v-model:to="to" label="กำหนดเอง" />
        </div>
        <h1 class="hidden text-xl font-bold print:block">{{ active.label }} · {{ active.snapshot ? today : rangeText }}</h1>
        <ErrorState v-if="error" :message="apiError(error, 'โหลดรายงานไม่สำเร็จ')" @retry="refresh()" />
        <USkeleton v-else-if="!data" class="h-96 w-full rounded-2xl" />
        <div v-else class="space-y-4" :class="status === 'pending' && 'opacity-60'">
          <KpiTiles :cards="cards" />
          <section class="panel p-4 sm:p-5"><h2 class="mb-4 font-semibold text-highlighted">{{ data.chart.series.length > 1 ? active.label : data.chart.series[0] }}<span v-if="!data.chart.time && data.rows.length > 10" class="font-normal text-muted"> · 10 อันดับแรก</span></h2><ReportChart :chart="data.chart" :format="show" /></section>
          <DataTable :columns="columns" :rows="rows" />
          <p v-if="active.note" class="text-xs text-muted">{{ active.note }}</p>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { KpiCard, KpiTone } from "~/config/kpis";
import type { Report, ReportFormat } from "~/types/report";
import type { DataColumn } from "~/types/table";

useHead({ title: "วิเคราะห์และรายงาน" });
const { formatMoney, formatNumber, formatDate } = useFormat();
const route = useRoute();

const listPrice = "มูลค่าเช่าคิดจากราคาตั้งตามกฎราคาหลายวัน ไม่รวมส่วนลด นับทั้งช่วงของการจองที่คาบเกี่ยวกับช่วงที่เลือก";
const reports = [
  { value: "revenue", label: "รายได้รายเดือน", icon: "solar:chart-2-linear" }, { value: "customers", label: "รายได้ตามลูกค้า", icon: "solar:buildings-linear" },
  { value: "categories", label: "รายได้ตามหมวดอุปกรณ์", icon: "solar:layers-minimalistic-linear", note: listPrice }, { value: "utilization", label: "อัตราการใช้งาน", icon: "solar:graph-up-linear" },
  { value: "popular", label: "เช่ามาก / น้อยที่สุด", icon: "solar:sort-by-time-linear", note: listPrice },
  { value: "roi", label: "ROI อุปกรณ์", icon: "solar:calculator-linear", note: `${listPrice} · อุปกรณ์ที่ไม่ได้ใส่มูลค่าทดแทนจะคิดผลตอบแทนไม่ได้` },
  { value: "profit", label: "กำไรโปรเจกต์", icon: "solar:wallet-linear", note: "นับโปรเจกต์ที่เริ่มในช่วงนี้ รายได้มาจากใบแจ้งหนี้ที่ส่งแล้ว" }, { value: "receivables", label: "ลูกหนี้ค้างชำระ", icon: "solar:clock-circle-linear", snapshot: true },
  { value: "maintenance", label: "ค่าซ่อมบำรุง", icon: "solar:sledgehammer-linear" }, { value: "subrentals", label: "ค่าเช่าช่วง", icon: "solar:hand-shake-linear" },
  { value: "labour", label: "ค่าแรงทีมงาน", icon: "solar:users-group-two-rounded-linear" }, { value: "stock", label: "สต็อกตามคลัง", icon: "solar:garage-linear", snapshot: true, note: "นับเฉพาะเครื่องที่ลงทะเบียนรายชิ้น" },
];
const active = computed(() => reports.find((item) => item.value === route.query.report) ?? reports[0]!);

const today = dayKey(new Date());
const presets = [[30, "30 วัน"], [90, "90 วัน"], [180, "180 วัน"], [365, "1 ปี"]].map(([days, label]) => ({ days: Number(days), label: String(label), from: addDays(today, 1 - Number(days)) }));
const from = ref(presets[1]!.from);
const to = ref(today);
// "Clear" in the date picker goes back to the default range: every report needs one.
watch(from, (value) => { if (!value) { from.value = presets[1]!.from; to.value = today; } });
const rangeText = computed(() => `${formatDate(from.value)} – ${formatDate(to.value)}`);

const { data, status, error, refresh } = await useFetch<Report>(() => `/api/proxy/reports/${active.value.value}`, {
  query: computed(() => ({ from: from.value || presets[1]!.from, to: to.value || today })),
});

const show = (value: string | number | null, format: ReportFormat): string => {
  if (value === null || value === "") return "—";
  if (format === "money") return formatMoney(value);
  if (format === "number") return formatNumber(Number(value));
  if (format === "percent") return `${formatNumber(Number(value))}%`;
  if (format === "days") return `${formatNumber(Number(value))} วัน`;
  return format === "date" ? formatDate(String(value)) : String(value);
};
const tiles: { icon: string; tone: KpiTone }[] = [
  { icon: "solar:chart-2-linear", tone: "primary" }, { icon: "solar:check-circle-linear", tone: "success" }, { icon: "solar:layers-minimalistic-linear", tone: "secondary" }, { icon: "solar:calculator-linear", tone: "warning" },
];
const cards = computed<KpiCard[]>(() => (data.value?.kpis ?? []).map((item, index) => ({ label: item.label, value: show(item.value, item.format), ...tiles[index % 4]! })));
type Row = Report["rows"][number] & { id: string };
const rows = computed<Row[]>(() => (data.value?.rows ?? []).map((row, index) => ({ ...row, id: String(index) })));
/** Numbers stay numbers so the table sorts them properly; the cell text is formatted separately. */
const columns = computed<DataColumn<Row>[]>(() => (data.value?.columns ?? []).map(({ key, label, format }) => ({
  key, label, align: ["text", "date"].includes(format) ? undefined : "right" as const, value: (row) => row[key], text: (row) => show(row[key] ?? null, format),
})));

const download = () => {
  const report = data.value;
  if (report) saveCsv(`report-${active.value.value}-${from.value}-${to.value}`, report.columns.map((column) => column.label),
    report.rows.map((row) => report.columns.map(({ key, format }) => format === "date" ? show(row[key] ?? null, format) : row[key])));
};
const print = () => window.print();
</script>
