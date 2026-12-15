<template>
  <UPopover v-model:open="open" :content="{ align: 'start' }">
    <UButton type="button" variant="outline" :color="from ? 'primary' : 'neutral'" icon="solar:calendar-linear" trailing-icon="solar:alt-arrow-down-linear" :aria-label="`${label}: ${text}`">{{ text }}</UButton>
    <template #content>
      <div class="flex flex-col sm:flex-row">
        <div class="grid grid-cols-3 gap-1 border-b border-default p-2 sm:w-36 sm:grid-cols-1 sm:content-start sm:border-b-0 sm:border-r">
          <UButton v-for="preset in presets" :key="preset.label" type="button" :variant="from === preset.from && to === preset.to ? 'soft' : 'ghost'" color="neutral" class="justify-center sm:justify-start" @click="apply(preset.from, preset.to)">{{ preset.label }}</UButton>
        </div>
        <div>
          <UCalendar v-model="draft" range size="lg" class="p-3" >
          <template #heading="{ value: heading }">{{ buddhistHeading(heading, locale) }}</template>
        </UCalendar>
          <div class="flex items-center justify-between gap-2 border-t border-default p-2">
            <span class="px-2 text-sm text-muted">{{ draft.start && !draft.end ? "เลือกวันสิ้นสุด" : "แตะวันเริ่ม แล้วแตะวันสิ้นสุด" }}</span>
            <UButton type="button" variant="ghost" color="neutral" :disabled="!from" @click="apply('', '')">ล้าง</UButton>
          </div>
        </div>
      </div>
    </template>
  </UPopover>
</template>

<script setup lang="ts">
import { type DateValue, parseDate } from "@internationalized/date";

/** Day keys (YYYY-MM-DD), both empty when no range is chosen. */
const from = defineModel<string>("from", { default: "" });
const to = defineModel<string>("to", { default: "" });
const props = withDefaults(defineProps<{ label?: string }>(), { label: "ช่วงวันที่" });
const emit = defineEmits<{ change: [] }>();

const { locale } = useI18n();
const open = ref(false);
const short = new Intl.DateTimeFormat("th-TH", { day: "numeric", month: "short", year: "2-digit", timeZone: "UTC" });
const text = computed(() => !from.value ? props.label
  : from.value === to.value ? short.format(dayFrom(from.value)) : `${short.format(dayFrom(from.value))} – ${short.format(dayFrom(to.value))}`);

const today = dayKey(new Date());
const monthStart = `${today.slice(0, 7)}-01`;
const nextMonth = `${addDays(monthStart, 32).slice(0, 7)}-01`;
const lastMonth = `${addDays(monthStart, -1).slice(0, 7)}-01`;
const sunday = addDays(today, -dayFrom(today).getUTCDay());
const presets = [
  { label: "วันนี้", from: today, to: today },
  { label: "สัปดาห์นี้", from: sunday, to: addDays(sunday, 6) },
  { label: "7 วันข้างหน้า", from: today, to: addDays(today, 6) },
  { label: "30 วันก่อน", from: addDays(today, -29), to: today },
  { label: "เดือนนี้", from: monthStart, to: addDays(nextMonth, -1) },
  { label: "เดือนก่อน", from: lastMonth, to: addDays(monthStart, -1) },
];

const draft = shallowRef<{ start: DateValue | undefined; end: DateValue | undefined }>({ start: undefined, end: undefined });
watch(open, (isOpen) => {
  if (isOpen) draft.value = { start: from.value ? parseDate(from.value) : undefined, end: to.value ? parseDate(to.value) : undefined };
});
const apply = (start: string, end: string) => {
  open.value = false;
  if (start === from.value && end === to.value) return;
  from.value = start;
  to.value = end;
  emit("change");
};
watch(draft, ({ start, end }) => {
  if (open.value && start && end) apply(start.toString().slice(0, 10), end.toString().slice(0, 10));
});
</script>
