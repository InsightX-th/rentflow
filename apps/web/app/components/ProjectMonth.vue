<template>
  <section>
    <div class="mb-3 flex items-center gap-2">
      <h2 class="mr-auto text-lg font-bold text-highlighted">{{ title.format(dayFrom(`${month}-01`)) }}</h2>
      <UButton variant="outline" color="neutral" @click="month = today.slice(0, 7); selected = today">เดือนนี้</UButton>
      <UButton variant="outline" color="neutral" icon="solar:alt-arrow-left-linear" aria-label="เดือนก่อน" @click="shift(-1)" />
      <UButton variant="outline" color="neutral" icon="solar:alt-arrow-right-linear" aria-label="เดือนถัดไป" @click="shift(1)" />
    </div>
    <ErrorState v-if="error" message="โหลดปฏิทินไม่สำเร็จ" @retry="refresh()" />
    <template v-else>
      <WallCalendar :weeks="weeks" :bookings="bookings" :month="month" class="hidden md:block" :class="status === 'pending' && 'opacity-60'" />

      <div class="md:hidden">
        <div class="panel grid grid-cols-7 p-2 text-center">
          <span v-for="key in weeks[0]" :key="key" class="pb-1 text-xs text-muted">{{ weekday.format(dayFrom(key)) }}</span>
          <button v-for="key in weeks.flat()" :key="key" type="button" class="flex min-h-12 flex-col items-center gap-1 rounded-xl py-1" :class="selected === key && 'bg-primary-soft'" :aria-pressed="selected === key" @click="selected = key">
            <span class="grid size-7 place-items-center rounded-full text-sm" :class="key === today ? 'bg-primary font-bold text-white' : !key.startsWith(month) && 'text-dimmed'">{{ Number(key.slice(8)) }}</span>
            <span class="flex h-1.5 gap-0.5"><i v-for="job in bookingsOn(bookings, key).slice(0, 3)" :key="job.id" class="size-1.5 rounded-full" :class="bookingStatus[job.status]?.tone" /></span>
          </button>
        </div>
        <h3 class="mb-2 mt-4 font-semibold">{{ dayTitle.format(dayFrom(selected)) }}</h3>
        <p v-if="!bookingsOn(bookings, selected).length" class="text-sm text-muted">ไม่มีงานวันนี้</p>
        <ul v-else class="panel divide-y divide-default"><li v-for="job in bookingsOn(bookings, selected)" :key="job.id"><BookingLine :booking="job" /></li></ul>
      </div>
      <UAlert v-if="(data?.total ?? 0) > bookings.length" color="warning" :title="`เดือนนี้มี ${data?.total} งาน แสดง ${bookings.length} งาน`" class="mt-3" />
      <BookingLegend />
    </template>
  </section>
</template>

<script setup lang="ts">
const today = dayKey(new Date());
const month = ref(today.slice(0, 7));
const selected = ref(today);
const title = new Intl.DateTimeFormat("th-TH", { month: "long", year: "numeric", timeZone: "UTC" });
const weekday = new Intl.DateTimeFormat("th-TH", { weekday: "short", timeZone: "UTC" });
const dayTitle = new Intl.DateTimeFormat("th-TH", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });

const weeks = computed(() => {
  const next = addDays(`${month.value}-01`, 32).slice(0, 7);
  return weeksBetween(`${month.value}-01`, addDays(`${next}-01`, -1));
});
const query = computed(() => ({ pageSize: 100, from: weeks.value[0]?.[0], to: weeks.value.at(-1)?.at(-1) }));
const { data, status, error, refresh } = await useFetch<{ items: CalendarBooking[]; total: number }>("/api/proxy/projects", { query, key: "project-month" });
const bookings = computed(() => data.value?.items ?? []);

const shift = (step: number) => {
  month.value = addDays(`${month.value}-01`, step > 0 ? 32 : -1).slice(0, 7);
  selected.value = `${month.value}-01`;
};
</script>
