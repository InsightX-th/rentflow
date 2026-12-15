<template>
  <div class="flex w-full gap-2">
    <UPopover v-model:open="open" class="min-w-0 flex-1">
      <UButton
        :id="id"
        v-bind="ariaAttrs"
        type="button"
        block
        variant="outline"
        :color="color === 'error' ? 'error' : 'neutral'"
        icon="solar:calendar-linear"
        class="justify-start font-normal"
        :class="!value && 'text-dimmed'"
      >{{ value ? formatter.format(value.toDate(zone)) : "เลือกวันที่" }}</UButton>
      <template #content>
        <UCalendar :model-value="value" size="lg" class="p-3" :min-value="minimum" @update:model-value="pick" >
          <template #heading="{ value: heading }">{{ buddhistHeading(heading, locale) }}</template>
        </UCalendar>
        <div class="flex justify-between border-t border-default p-2">
          <UButton type="button" variant="ghost" color="neutral" @click="pick(undefined)">ล้าง</UButton>
          <UButton type="button" variant="soft" @click="pick(today(zone))">วันนี้</UButton>
        </div>
      </template>
    </UPopover>
    <USelect v-if="time" :model-value="clock" :items="clocks" :disabled="!value" icon="solar:clock-circle-linear" aria-label="เวลา" class="w-32 shrink-0" @update:model-value="setClock" />
  </div>
</template>

<script setup lang="ts">
import { type CalendarDate, DateFormatter, parseDate, today } from "@internationalized/date";
import { useFormField } from "@nuxt/ui/composables/useFormField";

/** v-model is "YYYY-MM-DD", or "YYYY-MM-DDTHH:mm" with `time`; the same strings native inputs use. */
const props = defineProps<{ time?: boolean; min?: string }>();
const model = defineModel<string>({ default: "" });

const { id, color, ariaAttrs, emitFormChange } = useFormField({});
const zone = "Asia/Bangkok";
/** The th-TH locale already prints Buddhist years. */
const formatter = new DateFormatter("th-TH", { dateStyle: "long", timeZone: zone });
const { locale } = useI18n();
const open = ref(false);

const read = (text: string | undefined) => /^\d{4}-\d{2}-\d{2}/.test(text ?? "") ? parseDate((text ?? "").slice(0, 10)) : undefined;
const value = computed(() => read(model.value));
const minimum = computed(() => read(props.min));
const clock = computed(() => model.value.slice(11, 16) || "09:00");
const clocks = computed(() => [...new Set([
  ...Array.from({ length: 48 }, (_, index) => `${String(Math.floor(index / 2)).padStart(2, "0")}:${index % 2 ? "30" : "00"}`), clock.value,
])].sort());

const write = (date: string, hour: string) => {
  model.value = date && props.time ? `${date}T${hour}` : date;
  emitFormChange();
};
const pick = (date: unknown) => {
  write(date ? (date as CalendarDate).toString().slice(0, 10) : "", clock.value);
  open.value = false;
};
const setClock = (hour: string) => write(model.value.slice(0, 10), hour);
</script>
