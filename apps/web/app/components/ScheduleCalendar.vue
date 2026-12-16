<template>
  <!-- A wall calendar: one row per week, bars run across the days they cover. -->
  <div>
    <div class="hidden md:block">
      <div class="grid border-b border-default bg-muted text-center text-sm font-medium text-muted" :style="columns">
        <span v-for="key in weeks[0]" :key="key" class="py-2">{{ weekday.format(dayFrom(key)) }}</span>
      </div>
      <div
        v-for="(week, row) in layout" :key="week.days[0]" data-track class="relative border-b border-default last:border-0" :class="editable && 'cursor-pointer'"
        @click="editable && emit('create', { day: dayUnder($event, week.days) })" @dragover.prevent="over = dayUnder($event, week.days)" @dragleave="over = ''" @drop.prevent="place($event, week.days)"
      >
        <div class="pointer-events-none absolute inset-0 grid" :style="columns" aria-hidden="true">
          <i v-for="key in week.days" :key="key" class="border-l border-default first:border-l-0" :class="key === over ? 'bg-primary/25' : key === today ? 'bg-primary/8' : !days.includes(key) && 'bg-muted/70'" />
        </div>
        <div class="relative grid gap-y-1 pb-2" :style="{ ...columns, gridTemplateRows: `2.5rem repeat(${LANES}, 1.75rem) 1.25rem` }">
          <span v-for="(key, index) in week.days" :key="key" class="row-start-1 flex items-center gap-1 px-2 pt-1.5" :style="{ gridColumn: index + 1 }">
            <span class="grid size-7 place-items-center rounded-full text-sm tabular-nums" :class="key === today ? 'bg-primary font-bold text-white' : days.includes(key) ? 'font-semibold' : 'text-dimmed'">{{ Number(key.slice(8)) }}</span>
            <span v-if="key.endsWith('-01') || (row === 0 && index === 0)" class="text-xs font-semibold text-muted">{{ monthName.format(dayFrom(key)) }}</span>
          </span>
          <ScheduleBar
            v-for="bar in week.bars" :key="bar.booking.id" :item="bar.booking" :tone="tones[bar.booking.group]" :text="bar.booking.full ?? bar.booking.label" :starts="bar.starts" :ends="bar.ends" :editable="editable"
            :style="{ gridColumn: `${bar.from + 1} / span ${bar.span}`, gridRow: bar.lane + 2 }" @open="emit('open', $event)" @drag="startDrag($event, { itemId: bar.booking.id, grabbed: dayUnder($event, week.days) })"
          />
          <UPopover v-for="more in week.more" :key="more.key">
            <button type="button" class="truncate px-2 text-left text-xs font-semibold text-primary hover:underline" :style="{ gridColumn: more.column + 1, gridRow: LANES + 2 }" @click.stop>อีก {{ more.count }} รายการ</button>
            <template #content><ScheduleList class="max-h-96 w-80 overflow-y-auto" :items="on(more.key)" :tones="tones" :editable="editable" plain @open="emit('open', $event)" /></template>
          </UPopover>
        </div>
      </div>
    </div>

    <!-- Phones: dots on a small calendar, and the chosen day below it. -->
    <div class="md:hidden">
      <div class="grid p-2 text-center" :style="columns">
        <span v-for="key in weeks[0]" :key="key" class="pb-1 text-xs text-muted">{{ shortWeekday.format(dayFrom(key)) }}</span>
        <button v-for="key in weeks.flat()" :key="key" type="button" class="flex min-h-12 flex-col items-center gap-1 rounded-xl py-1" :class="selected === key && 'bg-primary-soft'" :aria-pressed="selected === key" :aria-label="dayTitle.format(dayFrom(key))" @click="selected = key">
          <span class="grid size-7 place-items-center rounded-full text-sm" :class="key === today ? 'bg-primary font-bold text-white' : !days.includes(key) && 'text-dimmed'">{{ Number(key.slice(8)) }}</span>
          <span class="flex h-1.5 gap-0.5"><i v-for="item in on(key).slice(0, 3)" :key="item.id" class="size-1.5 rounded-full" :class="tones[item.group]" /></span>
        </button>
      </div>
      <div class="border-t border-default">
        <div class="flex items-center justify-between gap-2 px-4 pt-3"><h3 class="font-semibold">{{ dayTitle.format(dayFrom(selected)) }}</h3><UButton v-if="editable" size="sm" variant="soft" icon="solar:add-linear" @click="emit('create', { day: selected })">เพิ่ม</UButton></div>
        <ScheduleList :items="on(selected)" :tones="tones" :editable="editable" plain @open="emit('open', $event)" />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { ScheduleCell, ScheduleItem, ScheduleMove } from "~/types/schedule";

const props = defineProps<{ days: string[]; weekends: boolean; items: ScheduleItem[]; tones: Record<string, string>; editable?: boolean }>();
const emit = defineEmits<{ create: [cell: ScheduleCell]; move: [move: ScheduleMove]; open: [id: string] }>();

const LANES = 3;
const today = dayKey(new Date());
const weekday = new Intl.DateTimeFormat("th-TH", { weekday: "long", timeZone: "UTC" });
const shortWeekday = new Intl.DateTimeFormat("th-TH", { weekday: "short", timeZone: "UTC" });
const monthName = new Intl.DateTimeFormat("th-TH", { month: "short", timeZone: "UTC" });
const dayTitle = new Intl.DateTimeFormat("th-TH", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });

const weeks = computed(() => weeksBetween(props.days[0] ?? today, props.days.at(-1) ?? today)
  .map((week) => props.weekends ? week : week.filter((key) => !isWeekend(key))));
const columns = computed(() => ({ gridTemplateColumns: `repeat(${props.weekends ? 7 : 5}, minmax(0, 1fr))` }));
const layout = computed(() => weeks.value.map((days) => layoutWeek(days, props.items, LANES)));
const on = (key: string) => props.items.filter((item) => dayKey(item.startDate) <= key && dayKey(item.endDate) >= key);

const selected = ref(today);
watch(() => props.days, (days) => { if (!days.includes(selected.value)) selected.value = days.includes(today) ? today : days[0] ?? today; }, { immediate: true });

const over = ref("");
const place = (event: DragEvent, days: string[]) => {
  const day = dayUnder(event, days);
  const { sourceId, itemId, grabbed } = dragged;
  over.value = "";
  if (!props.editable) return;
  if (sourceId) emit("create", { day, sourceId });
  else if (itemId && grabbed) emit("move", { id: itemId, days: daySpan(grabbed, day) });
};
</script>
