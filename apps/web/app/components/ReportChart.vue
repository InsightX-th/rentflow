<template>
  <figure>
    <figcaption v-if="chart.series.length > 1" class="mb-3 flex gap-4 text-xs text-muted"><span v-for="(name, index) in chart.series" :key="name" class="flex items-center gap-1.5"><i class="size-2.5 rounded-full" :class="tones[index]" />{{ name }}</span></figcaption>
    <p v-if="!points.length || !points.some((point) => point.values.some(Boolean))" class="py-12 text-center text-sm text-muted">ไม่มีข้อมูลในช่วงนี้</p>
    <div v-else-if="chart.time" class="overflow-x-auto" aria-hidden="true">
      <div class="flex h-60 items-stretch gap-1" :style="{ minWidth: `${points.length * 3}rem` }">
        <UTooltip v-for="point in points" :key="point.label" :text="describe(point)" :delay-duration="0">
          <div class="flex min-w-0 flex-1 flex-col rounded-lg hover:bg-muted/70">
            <div class="flex flex-1 items-end justify-center gap-0.5 border-b border-default"><i v-for="(value, index) in point.values" :key="index" class="w-1/3 max-w-7 rounded-t" :class="tones[index]" :style="{ height: `${size(value)}%` }" /></div>
            <span class="truncate pt-1.5 text-center text-xs text-muted">{{ point.label }}</span>
          </div>
        </UTooltip>
      </div>
    </div>
    <ul v-else class="space-y-2.5" aria-hidden="true">
      <li v-for="point in points" :key="point.label" class="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 text-sm sm:grid-cols-[14rem_minmax(0,1fr)_7rem]">
        <span class="truncate" :title="point.label">{{ point.label }}</span>
        <span class="col-span-2 row-start-2 h-4 sm:col-span-1 sm:row-start-auto"><i class="block h-full min-w-0.5 rounded-r" :class="(point.values[0] ?? 0) < 0 ? 'bg-[#b32424]' : tones[0]" :style="{ width: `${size(point.values[0] ?? 0)}%` }" /></span>
        <b class="text-right tabular-nums">{{ format(point.values[0] ?? 0, chart.format) }}</b>
      </li>
    </ul>
  </figure>
</template>

<script setup lang="ts">
import type { Report, ReportFormat } from "~/types/report";

/** The table under the chart holds the same numbers, so the drawing itself is hidden from screen readers. */
const props = defineProps<{ chart: Report["chart"]; format: (value: string | number | null, format: ReportFormat) => string }>();
/** Checked with the dataviz palette validator against the light and dark panels. */
const tones = ["bg-[#004dff] dark:bg-[#3d74ff]", "bg-[#00ab58]"];
const points = computed(() => props.chart.points);
const top = computed(() => props.chart.format === "percent" ? 100 : Math.max(1, ...points.value.flatMap((point) => point.values.map(Math.abs))));
const size = (value: number) => Math.abs(value) / top.value * 100;
const describe = (point: Report["chart"]["points"][number]) =>
  [point.label, ...point.values.map((value, index) => `${props.chart.series[index]} ${props.format(value, props.chart.format)}`)].join(" · ");
</script>
