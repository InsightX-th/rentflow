<template>
  <section>
    <div class="mb-2 flex flex-wrap items-center gap-x-4 gap-y-1">
      <h2 class="mr-auto font-semibold text-highlighted">รายได้ค่าเช่า 6 เดือน</h2>
      <span v-for="item in series" :key="item.key" class="flex items-center gap-1.5 text-xs text-muted"><i class="size-2.5 rounded-full" :class="item.tone" />{{ item.label }}</span>
      <UButton to="/reports" variant="link" trailing-icon="solar:arrow-right-linear">ดูรายงาน</UButton>
    </div>
    <div class="panel p-4">
      <ErrorState v-if="error" message="โหลดกราฟรายได้ไม่สำเร็จ" @retry="refresh()" />
      <p v-else-if="!total" class="py-14 text-center text-sm text-muted">ยังไม่มีรายได้ใน 6 เดือนนี้</p>
      <template v-else>
        <div class="relative h-56 pl-14" aria-hidden="true">
          <div v-for="tick in ticks" :key="tick" class="absolute inset-x-0 border-t border-muted" :style="{ bottom: `${tick / top * 100}%` }">
            <span class="absolute -top-2 left-0 w-12 text-right text-[11px] text-muted tabular-nums">{{ compact.format(tick) }}</span>
          </div>
          <div class="relative grid h-full grid-cols-6">
            <UTooltip v-for="row in months" :key="row.month" :text="`${row.month} · ออกใบแจ้งหนี้ ${formatMoney(row.value)} · รับชำระ ${formatMoney(row.paid)}`" :delay-duration="0">
              <div class="flex h-full items-end justify-center gap-0.5 rounded-lg hover:bg-muted/70">
                <div v-for="item in series" :key="item.key" class="w-1/4 max-w-6 rounded-t" :class="item.tone" :style="{ height: `${row[item.key] / top * 100}%` }" />
              </div>
            </UTooltip>
          </div>
        </div>
        <div class="grid grid-cols-6 pl-14 pt-2 text-center text-xs text-muted" aria-hidden="true"><span v-for="row in months" :key="row.month">{{ row.month }}</span></div>
        <table class="sr-only">
          <caption>รายได้ค่าเช่า 6 เดือน</caption>
          <thead><tr><th>เดือน</th><th v-for="item in series" :key="item.key">{{ item.label }}</th></tr></thead>
          <tbody><tr v-for="row in months" :key="row.month"><th>{{ row.month }}</th><td v-for="item in series" :key="item.key">{{ formatMoney(row[item.key]) }}</td></tr></tbody>
        </table>
      </template>
    </div>
  </section>
</template>

<script setup lang="ts">
import type { RevenueMonth } from "~/types/api";

const { formatMoney } = useFormat();
const { data: months, error, refresh } = await useFetch<RevenueMonth[]>("/api/proxy/dashboard/revenue-trend", { default: () => [] });

/** Checked with the dataviz palette validator against the light and dark panels. */
const series = [
  { key: "value", label: "ออกใบแจ้งหนี้", tone: "bg-[#004dff] dark:bg-[#3d74ff]" },
  { key: "paid", label: "รับชำระ", tone: "bg-[#00ab58]" },
] as const;
const total = computed(() => months.value.reduce((sum, row) => sum + row.value + row.paid, 0));
const compact = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 });
const step = computed(() => {
  const rough = Math.max(...months.value.flatMap((row) => [row.value, row.paid]), 1) / 4;
  const power = 10 ** Math.floor(Math.log10(rough));
  return ([1, 2, 2.5, 5, 10].find((factor) => factor * power >= rough) ?? 10) * power;
});
const top = computed(() => step.value * 4);
const ticks = computed(() => [0, 1, 2, 3, 4].map((index) => index * step.value));
</script>
