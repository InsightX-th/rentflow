<template>
  <div ref="strip" class="overflow-x-auto">
    <div :style="{ minWidth: `calc(var(--name) + ${days.length * cell}rem)` }" class="[--name:8rem] sm:[--name:14rem]">
      <div class="flex border-b border-default bg-muted text-center text-xs text-muted">
        <span class="sticky left-0 z-10 w-(--name) shrink-0 self-stretch border-r border-default bg-muted px-3 pb-1.5 pt-6 text-left">{{ rows.length }} แถว</span>
        <div class="min-w-0 flex-1">
          <div class="flex"><span v-for="month in months" :key="month.label" class="sticky left-(--name) truncate border-l border-default px-2 py-1 text-left font-semibold text-highlighted first:border-l-0" :style="{ width: `${month.days / days.length * 100}%` }">{{ month.label }}</span></div>
          <div class="grid" :style="columns">
            <span v-for="key in days" :key="key" class="py-1" :class="key === today ? 'bg-primary font-bold text-white' : isWeekend(key) && 'bg-accented/50'">
              <template v-if="cell > 2">{{ weekday.format(dayFrom(key)) }}</template><b class="block tabular-nums" :class="[cell > 2 && 'text-sm', key !== today && 'text-highlighted']">{{ Number(key.slice(8)) }}</b>
            </span>
          </div>
        </div>
      </div>
      <div v-for="row in layout" :key="row.id" class="flex border-b border-default last:border-0">
        <div class="sticky left-0 z-10 w-(--name) shrink-0 border-r border-default bg-panel px-3 py-2 text-sm">
          <component :is="row.to ? NuxtLink : 'p'" :to="row.to" class="line-clamp-2 font-medium leading-snug" :class="row.to && 'hover:underline'">{{ row.label }}</component>
          <p class="truncate text-xs text-muted">{{ row.sub }}</p>
        </div>
        <div
          class="relative grid min-h-12 flex-1 content-start gap-y-1 py-1.5" :class="editable && 'cursor-pointer'" :style="columns" data-track :data-row="row.id"
          @click="editable && emit('create', { rowId: row.id, day: dayUnder($event, days) })"
          @dragover.prevent="over = { rowId: row.id, day: dayUnder($event, days) }" @dragleave="over = undefined" @drop.prevent="place(row.id, $event)"
        >
          <div class="pointer-events-none absolute inset-0 grid" :style="columns" aria-hidden="true">
            <i v-for="key in days" :key="key" class="border-l border-default first:border-l-0" :class="over?.rowId === row.id && over.day === key ? 'bg-primary/25' : key === today ? 'bg-primary/10' : isWeekend(key) && 'bg-muted/70'" />
          </div>
          <ScheduleBar
            v-for="bar in row.week.bars" :key="bar.booking.id" class="h-8" :item="bar.booking" :tone="tones[bar.booking.group]" :text="bar.booking.label" :starts="bar.starts" :ends="bar.ends" :narrow="bar.span === 1 && cell < 4" :editable="editable"
            :style="{ gridColumn: `${bar.from + 1} / span ${bar.span}`, gridRow: bar.lane + 1 }" @open="emit('open', $event)" @drag="startDrag($event, { itemId: bar.booking.id, grabbed: dayUnder($event, days) })"
          />
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { NuxtLink } from "#components";
import type { ScheduleCell, ScheduleItem, ScheduleMove, ScheduleRow } from "~/types/schedule";

const props = defineProps<{ days: string[]; rows: ScheduleRow[]; items: ScheduleItem[]; tones: Record<string, string>; editable?: boolean }>();
const emit = defineEmits<{ create: [cell: ScheduleCell]; move: [move: ScheduleMove]; open: [id: string] }>();

const today = dayKey(new Date());
/** Narrowest a day may get, in rem. A quarter has no room for weekday names. */
const cell = computed(() => props.days.length > 31 ? 1.5 : props.days.length > 14 ? 2.5 : 4.5);
const columns = computed(() => ({ gridTemplateColumns: `repeat(${props.days.length}, minmax(0, 1fr))` }));
const weekday = new Intl.DateTimeFormat("th-TH", { weekday: "short", timeZone: "UTC" });
const monthName = new Intl.DateTimeFormat("th-TH", { month: "long", year: "numeric", timeZone: "UTC" });
const months = computed(() => {
  const counts = new Map<string, number>();
  for (const key of props.days) counts.set(key.slice(0, 7), (counts.get(key.slice(0, 7)) ?? 0) + 1);
  return [...counts].map(([month, days]) => ({ label: monthName.format(dayFrom(`${month}-01`)), days }));
});
const layout = computed(() => props.rows.map((row) => ({ ...row, week: layoutWeek(props.days, props.items.filter((item) => item.rowId === row.id), 99) })));

const strip = useTemplateRef<HTMLElement>("strip");
/** A month or a quarter is wider than the screen; open it near today instead of on the 1st. */
const reveal = () => {
  const element = strip.value;
  const index = props.days.indexOf(today);
  if (!element || index < 0) return;
  const name = element.querySelector<HTMLElement>(".sticky")?.offsetWidth ?? 0;
  element.scrollLeft = (element.scrollWidth - name) / props.days.length * Math.max(0, index - 2);
};
onMounted(reveal);
watch(() => props.days, () => nextTick(reveal));

const over = ref<{ rowId: string; day: string }>();
const place = (rowId: string, event: DragEvent) => {
  const day = dayUnder(event, props.days);
  const { sourceId, itemId, grabbed } = dragged;
  over.value = undefined;
  if (!props.editable) return;
  if (sourceId) emit("create", { rowId, day, sourceId });
  else if (itemId && grabbed) emit("move", { id: itemId, rowId, days: daySpan(grabbed, day) });
};
</script>
