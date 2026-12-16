<template>
  <div class="grid items-start gap-4" :class="editable && sources.length > 0 && 'xl:grid-cols-[14rem_minmax(0,1fr)]'">
    <section v-if="editable && sources.length" class="panel p-3 max-xl:hidden">
      <h2 class="text-sm font-semibold text-highlighted">{{ sourceTitle }}</h2>
      <p class="mb-2 text-xs text-muted">ลากไปวางบนแถวและวันที่ต้องการ</p>
      <ul class="max-h-[32rem] space-y-1.5 overflow-y-auto">
        <li v-for="source in sources" :key="source.id" draggable="true" class="cursor-grab rounded-lg border border-default bg-muted px-2.5 py-2 text-sm active:cursor-grabbing" @dragstart="start($event, { sourceId: source.id })" @dragend="drop = undefined">
          <p class="truncate font-medium">{{ source.label }}</p><p class="truncate text-xs text-muted">{{ source.sub }}</p>
        </li>
      </ul>
    </section>

    <section class="panel min-w-0">
      <div class="flex flex-wrap items-center gap-2 border-b border-default p-3">
        <h2 class="mr-auto font-semibold text-highlighted">{{ title }}</h2>
        <slot name="filters" />
        <USelect v-model="length" :items="lengths" aria-label="ช่วงที่แสดง" class="w-32" />
        <UButton variant="outline" color="neutral" @click="from = today">วันนี้</UButton>
        <UButton variant="outline" color="neutral" icon="solar:alt-arrow-left-linear" aria-label="ช่วงก่อนหน้า" @click="from = addDays(from, -length)" />
        <UButton variant="outline" color="neutral" icon="solar:alt-arrow-right-linear" aria-label="ช่วงถัดไป" @click="from = addDays(from, length)" />
      </div>
      <p v-if="!rows.length" class="p-8 text-center text-sm text-muted">{{ emptyText }}</p>
      <div v-else class="overflow-x-auto" :class="loading && 'opacity-60'">
        <div :style="{ minWidth: `calc(var(--name) + ${days.length * (length > 14 ? 2.75 : 4.5)}rem)` }" class="[--name:8rem] sm:[--name:12rem]">
          <div class="flex border-b border-default bg-muted text-center text-xs text-muted">
            <span class="sticky left-0 z-10 w-(--name) shrink-0 bg-muted" />
            <span class="grid flex-1" :style="columns"><span v-for="key in days" :key="key" class="py-1.5" :class="key === today && 'font-bold text-primary'">{{ weekday.format(dayFrom(key)) }}<b class="block text-sm" :class="key !== today && 'text-highlighted'">{{ Number(key.slice(8)) }}</b></span></span>
          </div>
          <div v-for="row in layout" :key="row.id" class="flex border-b border-default last:border-0">
            <div class="sticky left-0 z-10 w-(--name) shrink-0 border-r border-default bg-panel px-3 py-2 text-sm"><p class="truncate font-medium" :title="row.label">{{ row.label }}</p><p class="truncate text-xs text-muted">{{ row.sub }}</p></div>
            <div
              class="relative grid min-h-12 flex-1 content-start gap-y-1 py-1.5"
              :class="editable && 'cursor-pointer'"
              :style="columns"
              :data-row="row.id"
              @click="editable && emit('create', { rowId: row.id, day: dayAt($event) })"
              @dragover.prevent="drop = { rowId: row.id, day: dayAt($event) }"
              @drop.prevent="place(row.id, $event)"
            >
              <div class="pointer-events-none absolute inset-0 grid" :style="columns" aria-hidden="true">
                <i v-for="key in days" :key="key" class="border-l border-default first:border-l-0" :class="drop?.rowId === row.id && drop.day === key ? 'bg-primary/25' : key === today ? 'bg-primary/8' : isWeekend(key) && 'bg-muted/60'" />
              </div>
              <button
                v-for="bar in row.week.bars"
                :key="bar.booking.id"
                type="button"
                :draggable="editable"
                class="relative mx-0.5 flex h-8 min-w-0 items-center gap-1 px-2 text-left text-xs font-medium hover:brightness-110"
                :class="[bar.booking.conflict ? 'bg-[#b32424] text-white' : bar.booking.tone, bar.starts && 'rounded-l-lg', bar.ends && 'rounded-r-lg', editable && 'cursor-grab']"
                :style="{ gridColumn: `${bar.from + 1} / span ${bar.span}`, gridRow: bar.lane + 1 }"
                :title="bar.booking.hint"
                @click.stop="emit('open', bar.booking.id)"
                @dragstart="start($event, { barId: bar.booking.id, grabbed: dayAt($event, true) })"
                @dragend="drop = undefined"
              >
                <UIcon v-if="bar.booking.conflict" name="solar:danger-triangle-linear" class="size-3.5 shrink-0" /><span class="truncate">{{ bar.booking.label }}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
      <p class="flex flex-wrap gap-x-4 gap-y-1 border-t border-default p-3 text-xs text-muted">
        <span v-for="item in legend" :key="item.label" class="flex items-center gap-1.5"><i class="size-3 rounded" :class="item.tone" />{{ item.label }}</span>
        <span class="flex items-center gap-1.5"><i class="size-3 rounded bg-[#b32424]" />ชนกัน</span>
        <span v-if="editable" class="ml-auto">แตะช่องว่างเพื่อเพิ่ม แตะแถบเพื่อแก้<span class="max-xl:hidden"> หรือลากแถบเพื่อย้าย</span></span>
      </p>
    </section>
  </div>
</template>

<script setup lang="ts">
import type { GridBar, GridMove, GridRow, GridSource } from "~/types/grid";

const props = withDefaults(defineProps<{
  title: string; rows: GridRow[]; bars: GridBar[]; legend: { label: string; tone: string }[];
  sources?: GridSource[]; sourceTitle?: string; emptyText?: string; editable?: boolean; loading?: boolean;
}>(), { sources: () => [], sourceTitle: "โปรเจกต์", emptyText: "ยังไม่มีข้อมูล" });
const emit = defineEmits<{ create: [cell: { rowId: string; day: string; sourceId?: string }]; move: [move: GridMove]; open: [id: string] }>();
const from = defineModel<string>("from", { required: true });
const length = defineModel<number>("length", { required: true });

const today = dayKey(new Date());
const lengths = [{ label: "1 สัปดาห์", value: 7 }, { label: "2 สัปดาห์", value: 14 }, { label: "4 สัปดาห์", value: 28 }];
const days = computed(() => Array.from({ length: length.value }, (_, index) => addDays(from.value, index)));
const columns = computed(() => ({ gridTemplateColumns: `repeat(${days.value.length}, minmax(0, 1fr))` }));
const weekday = new Intl.DateTimeFormat("th-TH", { weekday: "short", timeZone: "UTC" });
const isWeekend = (key: string) => [0, 6].includes(dayFrom(key).getUTCDay());
const layout = computed(() => props.rows.map((row) => ({ ...row, week: layoutWeek(days.value, props.bars.filter((bar) => bar.rowId === row.id), 99) })));

/** Bars cover the cells under them, so the day comes from where the pointer is along the row. */
const dayAt = (event: MouseEvent, onBar = false) => {
  const target = event.currentTarget as HTMLElement;
  const { left, width } = (onBar ? target.closest("[data-row]") ?? target : target).getBoundingClientRect();
  const column = Math.floor((event.clientX - left) / width * days.value.length);
  return days.value[Math.min(days.value.length - 1, Math.max(0, column))] ?? today;
};

const drop = ref<{ rowId: string; day: string }>();
let dragging: { sourceId?: string; barId?: string; grabbed?: string } = {};
const start = (event: DragEvent, what: typeof dragging) => {
  dragging = what;
  // Firefox only starts a drag that carries data.
  event.dataTransfer?.setData("text/plain", what.sourceId ?? what.barId ?? "");
};
const place = (rowId: string, event: DragEvent) => {
  const day = dayAt(event);
  const { sourceId, barId, grabbed } = dragging;
  drop.value = undefined;
  dragging = {};
  if (!props.editable) return;
  if (sourceId) emit("create", { rowId, day, sourceId });
  else if (barId && grabbed) emit("move", { id: barId, rowId, days: daySpan(grabbed, day) });
};
</script>
