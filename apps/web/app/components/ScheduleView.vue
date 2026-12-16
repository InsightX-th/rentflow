<template>
  <div class="grid items-start gap-4" :class="showSources && 'xl:grid-cols-[14rem_minmax(0,1fr)]'">
    <section v-if="showSources" class="panel p-3 max-xl:hidden">
      <h2 class="text-sm font-semibold text-highlighted">โปรเจกต์</h2>
      <p class="mb-2 text-xs text-muted">ลากไปวางบนวันที่ต้องการ</p>
      <ul class="max-h-[32rem] space-y-1.5 overflow-y-auto">
        <li v-for="source in sources" :key="source.id" draggable="true" class="cursor-grab rounded-lg border border-default bg-muted px-2.5 py-2 text-sm active:cursor-grabbing" @dragstart="startDrag($event, { sourceId: source.id })">
          <p class="truncate font-medium">{{ source.label }}</p><p class="truncate text-xs text-muted">{{ source.sub }}</p>
        </li>
      </ul>
    </section>

    <section class="panel min-w-0 overflow-hidden" :aria-label="title">
      <div class="flex flex-wrap items-center gap-2 border-b border-default p-3">
        <div class="flex items-center gap-1">
          <UButton variant="ghost" color="neutral" icon="solar:alt-arrow-left-linear" aria-label="ช่วงก่อนหน้า" @click="anchor = shiftRange(prefs.range, anchor, -1)" />
          <UButton variant="ghost" color="neutral" icon="solar:alt-arrow-right-linear" aria-label="ช่วงถัดไป" @click="anchor = shiftRange(prefs.range, anchor, 1)" />
        </div>
        <h2 class="mr-auto text-lg font-bold text-highlighted" aria-live="polite">{{ heading }}</h2>
        <UButton variant="outline" color="neutral" @click="anchor = today">วันนี้</UButton>
        <USelect v-model="prefs.range" :items="scheduleRanges" aria-label="ช่วงเวลาที่แสดง" class="w-32" />
        <div class="flex rounded-xl bg-muted p-1" role="radiogroup" aria-label="รูปแบบการแสดง">
          <button v-for="option in scheduleLayouts" :key="option.value" type="button" role="radio" :aria-checked="prefs.layout === option.value" :aria-label="option.label" class="flex min-h-8 items-center gap-1.5 rounded-lg px-2.5 text-sm" :class="prefs.layout === option.value ? 'bg-panel font-semibold text-primary shadow-sm' : 'text-muted hover:text-highlighted'" @click="prefs.layout = option.value">
            <UIcon :name="option.icon" class="size-4.5 shrink-0" /><span class="hidden" :class="showSources ? '2xl:inline' : 'sm:inline'">{{ option.label }}</span>
          </button>
        </div>
        <UPopover :content="{ align: 'end' }">
          <UButton variant="outline" :color="changes ? 'primary' : 'neutral'" icon="solar:filter-linear" trailing-icon="solar:alt-arrow-down-linear">ตัวกรอง<template v-if="changes"> ({{ changes }})</template></UButton>
          <template #content>
            <div class="w-72 space-y-4 p-4">
              <UInput v-model="search" icon="solar:magnifier-linear" placeholder="ค้นหาในตารางนี้" aria-label="ค้นหาในตารางนี้" class="w-full" />
              <div v-if="$slots.filters" class="space-y-2"><slot name="filters" /></div>
              <fieldset class="space-y-2"><legend class="mb-2 text-xs font-semibold text-muted">แสดงรายการ</legend>
                <label v-for="group in groups" :key="group.key" class="flex min-h-7 cursor-pointer items-center gap-2.5 text-sm">
                  <UCheckbox :model-value="!prefs.hidden.includes(group.key)" :aria-label="`แสดง ${group.label}`" @update:model-value="toggle(group.key)" /><i class="size-3 rounded" :class="group.tone" />{{ group.label }}
                </label>
              </fieldset>
              <fieldset class="space-y-2 border-t border-default pt-3"><legend class="sr-only">การแสดงผล</legend>
                <USwitch v-model="prefs.weekends" label="แสดงวันเสาร์–อาทิตย์" />
                <USwitch v-if="fixedRows" v-model="prefs.emptyRows" label="แสดงแถวที่ไม่มีรายการ" description="ใช้กับแบบไทม์ไลน์" />
              </fieldset>
              <UButton v-if="changes" block variant="soft" color="neutral" @click="reset">ล้างตัวกรอง</UButton>
            </div>
          </template>
        </UPopover>
      </div>

      <div :class="loading && 'opacity-60'">
        <ScheduleCalendar v-if="prefs.layout === 'calendar'" :days="days" :weekends="prefs.weekends" :items="visible" :tones="tones" :editable="editable" @create="emit('create', $event)" @move="emit('move', $event)" @open="emit('open', $event)" />
        <ScheduleList v-else-if="prefs.layout === 'list'" :items="inside" :tones="tones" :editable="editable" :from="days[0]" @open="emit('open', $event)" />
        <p v-else-if="!shownRows.length" class="p-10 text-center text-sm text-muted">{{ changes ? "ไม่พบรายการตามตัวกรอง" : emptyText }}</p>
        <ScheduleTimeline v-else :days="shownDays" :rows="shownRows" :items="visible" :tones="tones" :editable="editable" @create="emit('create', $event)" @move="emit('move', $event)" @open="emit('open', $event)" />
      </div>

      <p class="flex flex-wrap gap-x-4 gap-y-1 border-t border-default p-3 text-xs text-muted">
        <span v-for="group in groups.filter(({ key }) => !prefs.hidden.includes(key))" :key="group.key" class="flex items-center gap-1.5"><i class="size-3 rounded" :class="group.tone" />{{ group.label }}</span>
        <span v-if="items.some((item) => item.conflict)" class="flex items-center gap-1.5"><i class="size-3 rounded bg-[#b32424]" />ชนกัน</span>
        <span v-if="editable && prefs.layout !== 'list'" class="ml-auto max-md:hidden">คลิกช่องว่างเพื่อเพิ่ม คลิกแถบเพื่อแก้ หรือลากแถบเพื่อย้าย</span>
      </p>
    </section>
  </div>
</template>

<script setup lang="ts">
import type { Schedule } from "~/composables/useSchedule";
import type { ScheduleCell, ScheduleGroup, ScheduleItem, ScheduleMove, ScheduleRow, ScheduleSource } from "~/types/schedule";

const props = withDefaults(defineProps<{
  schedule: Schedule;
  title: string;
  items: ScheduleItem[];
  groups: ScheduleGroup[];
  /** People, vehicles or equipment. Without it each item is a line of its own. */
  rows?: ScheduleRow[];
  sources?: ScheduleSource[];
  /** Filters in the page's own slot that are set, for the count on the button. */
  activeFilters?: number;
  emptyText?: string; editable?: boolean; loading?: boolean;
}>(), { rows: undefined, sources: () => [], activeFilters: 0, emptyText: "ไม่มีรายการในช่วงนี้" });
const emit = defineEmits<{ create: [cell: ScheduleCell]; move: [move: ScheduleMove]; open: [id: string]; reset: [] }>();

const today = dayKey(new Date());
// The same objects for as long as the page is open.
 
const { base, prefs, anchor, days } = props.schedule;
const shownDays = computed(() => prefs.weekends ? days.value : days.value.filter((key) => !isWeekend(key)));

const day = new Intl.DateTimeFormat("th-TH", { day: "numeric", month: "short", timeZone: "UTC" });
const month = new Intl.DateTimeFormat("th-TH", { month: "long", year: "numeric", timeZone: "UTC" });
const shortMonth = new Intl.DateTimeFormat("th-TH", { month: "short", year: "numeric", timeZone: "UTC" });
const heading = computed(() => {
  const [first, last] = [dayFrom(days.value[0] ?? today), dayFrom(days.value.at(-1) ?? today)];
  if (prefs.range === "month") return month.format(first);
  return prefs.range === "quarter" ? `${shortMonth.format(first)} – ${shortMonth.format(last)}` : `${day.format(first)} – ${day.format(last)} ${last.getUTCFullYear() + 543}`;
});

const search = ref("");
const rowLabels = computed(() => new Map(props.rows?.map((row) => [row.id, `${row.label} ${row.sub ?? ""}`])));
const matches = (text: string) => text.toLocaleLowerCase().includes(search.value.trim().toLocaleLowerCase());
const visible = computed(() => props.items.filter((item) => !prefs.hidden.includes(item.group)
  && (!search.value.trim() || matches(`${item.label} ${item.full ?? ""} ${item.hint} ${rowLabels.value.get(item.rowId) ?? ""}`))));
const inside = computed(() => visible.value.filter((item) => shownDays.value.some((key) => dayKey(item.startDate) <= key && dayKey(item.endDate) >= key)));
const fixedRows = computed(() => props.rows !== undefined);
const shownRows = computed<ScheduleRow[]>(() => {
  if (!props.rows) return [...inside.value].sort((a, b) => a.startDate.localeCompare(b.startDate)).map((item) => ({ id: item.rowId, label: item.label, sub: item.hint, to: item.to }));
  const used = new Set(inside.value.map((item) => item.rowId));
  return props.rows.filter((row) => used.has(row.id) || (prefs.emptyRows && (!search.value.trim() || matches(rowLabels.value.get(row.id) ?? ""))));
});
const tones = computed(() => Object.fromEntries(props.groups.map(({ key, tone }) => [key, tone])));
const showSources = computed(() => Boolean(props.editable && props.sources.length && prefs.layout !== "list"));

const toggle = (key: string) => { prefs.hidden = prefs.hidden.includes(key) ? prefs.hidden.filter((item) => item !== key) : [...prefs.hidden, key]; };
const changes = computed(() => prefs.hidden.filter((key) => !base.hidden.includes(key)).length + Number(prefs.weekends !== base.weekends)
  + Number(prefs.emptyRows !== base.emptyRows) + Number(Boolean(search.value.trim())) + props.activeFilters);
const reset = () => {
  Object.assign(prefs, { weekends: base.weekends, emptyRows: base.emptyRows, hidden: [...base.hidden] });
  search.value = "";
  emit("reset");
};
</script>
