<template>
  <p v-if="!items.length" class="p-6 text-center text-sm text-muted">ไม่มีรายการ</p>
  <div v-else>
    <section v-for="group in groups" :key="group.title">
      <h3 v-if="!plain" class="border-b border-default bg-muted px-4 py-2 text-sm font-semibold">{{ group.title }}</h3>
      <ul class="divide-y divide-default border-b border-default last:border-b-0">
        <li v-for="item in group.items" :key="item.id">
          <component :is="item.to && !editable ? NuxtLink : 'button'" v-bind="item.to && !editable ? { to: item.to } : { type: 'button' }" class="flex min-h-14 w-full gap-3 px-4 py-2.5 text-left hover:bg-muted/60" @click="!(item.to && !editable) && emit('open', item.id)">
            <span class="w-1.5 shrink-0 rounded-full" :class="item.conflict ? 'bg-[#b32424]' : tones[item.group]" />
            <span class="min-w-0 flex-1"><span class="block text-sm font-semibold text-highlighted">{{ item.full ?? item.label }}</span><span class="block text-xs text-muted">{{ item.hint }}</span></span>
            <UBadge v-if="item.conflict" color="error" variant="subtle" class="shrink-0 self-center rounded-full">ชนกัน</UBadge>
          </component>
        </li>
      </ul>
    </section>
  </div>
</template>

<script setup lang="ts">
import { NuxtLink } from "#components";
import type { ScheduleItem } from "~/types/schedule";

const props = defineProps<{
  items: ScheduleItem[]; tones: Record<string, string>; editable?: boolean;
  /** First day shown: what began before it goes under one heading. */
  from?: string;
  /** Without day headings. */
  plain?: boolean;
}>();
const emit = defineEmits<{ open: [id: string] }>();
const title = new Intl.DateTimeFormat("th-TH", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });

const groups = computed(() => {
  const byDay = new Map<string, ScheduleItem[]>();
  for (const item of [...props.items].sort((a, b) => a.startDate.localeCompare(b.startDate))) {
    const start = dayKey(item.startDate);
    const key = props.plain ? "" : props.from && start < props.from ? "เริ่มไปก่อนหน้านี้" : title.format(dayFrom(start));
    byDay.set(key, [...byDay.get(key) ?? [], item]);
  }
  return [...byDay].map(([heading, items]) => ({ title: heading, items }));
});
</script>
