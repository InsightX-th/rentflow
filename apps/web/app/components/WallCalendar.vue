<template>
  <!-- A wall calendar: one row per week, jobs run across the days they cover. -->
  <div class="panel overflow-hidden">
    <div class="grid grid-cols-7 border-b border-default bg-muted text-center text-sm font-medium text-muted">
      <span v-for="key in weeks[0]" :key="key" class="py-2">{{ weekday.format(dayFrom(key)) }}</span>
    </div>
    <div v-for="(week, row) in rows" :key="week.days[0]" class="relative border-b border-default last:border-0">
      <div class="absolute inset-0 grid grid-cols-7" aria-hidden="true">
        <i v-for="key in week.days" :key="key" class="border-l border-default first:border-l-0" :class="key === today ? 'bg-primary/8' : muted(key) && 'bg-muted/70'" />
      </div>
      <div class="relative grid grid-cols-7 gap-y-1 pb-2" :style="{ gridTemplateRows: `2.5rem repeat(${maxLanes}, 1.75rem) 1.25rem` }">
        <span v-for="(key, index) in week.days" :key="key" class="row-start-1 flex items-center gap-1 px-2 pt-1.5" :style="{ gridColumn: index + 1 }">
          <span class="grid size-7 place-items-center rounded-full text-sm tabular-nums" :class="key === today ? 'bg-primary font-bold text-white' : muted(key) ? 'text-dimmed' : 'font-semibold'">{{ Number(key.slice(8)) }}</span>
          <span v-if="key.endsWith('-01') || (row === 0 && index === 0)" class="text-xs font-semibold text-muted">{{ monthName.format(dayFrom(key)) }}</span>
        </span>
        <NuxtLink
          v-for="bar in week.bars"
          :key="bar.booking.id"
          :to="`/projects/${bar.booking.id}`"
          :title="`${bar.booking.name} · ${bookingPeriod(bar.booking)}`"
          class="flex min-w-0 items-center gap-1.5 truncate px-2 text-[13px] font-medium hover:brightness-110"
          :class="[bookingStatus[bar.booking.status]?.tone ?? 'bg-primary text-white', bar.starts && 'ml-1 rounded-l-lg', bar.ends && 'mr-1 rounded-r-lg']"
          :style="{ gridColumn: `${bar.from + 1} / span ${bar.span}`, gridRow: bar.lane + 2 }"
        >
          <UIcon v-if="!bar.starts" name="solar:alt-arrow-left-linear" class="size-3.5 shrink-0" />
          <span class="truncate">{{ bar.booking.name }}</span>
          <UIcon v-if="!bar.ends" name="solar:alt-arrow-right-linear" class="ml-auto size-3.5 shrink-0" />
        </NuxtLink>
        <UPopover v-for="more in week.more" :key="more.key">
          <button type="button" class="truncate px-2 text-left text-xs font-semibold text-primary hover:underline" :style="{ gridColumn: more.column + 1, gridRow: maxLanes + 2 }">อีก {{ more.count }} งาน</button>
          <template #content>
            <ul class="w-72 space-y-2 p-3">
              <li v-for="booking in on(more.key)" :key="booking.id"><NuxtLink :to="`/projects/${booking.id}`" class="block text-sm font-medium hover:underline">{{ booking.name }}<span class="block text-xs font-normal text-muted">{{ bookingPeriod(booking) }}</span></NuxtLink></li>
            </ul>
          </template>
        </UPopover>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
const props = withDefaults(defineProps<{
  /** Seven consecutive day keys per week. */
  weeks: string[][];
  bookings: CalendarBooking[];
  /** Days outside this month (YYYY-MM), or before today when omitted, are dimmed. */
  month?: string;
  maxLanes?: number;
}>(), { month: "", maxLanes: 3 });

const today = dayKey(new Date());
const weekday = new Intl.DateTimeFormat("th-TH", { weekday: "long", timeZone: "UTC" });
const monthName = new Intl.DateTimeFormat("th-TH", { month: "short", timeZone: "UTC" });
const muted = (key: string) => props.month ? !key.startsWith(props.month) : key < today;
const on = (key: string) => bookingsOn(props.bookings, key);
const rows = computed(() => props.weeks.map((days) => layoutWeek(days, props.bookings, props.maxLanes)));
</script>
