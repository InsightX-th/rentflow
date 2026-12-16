<template>
  <div>
    <ErrorState v-if="error" message="โหลดปฏิทินไม่สำเร็จ" @retry="refresh()" />
    <ScheduleView v-show="!error" :schedule="schedule" title="ปฏิทินโปรเจกต์" :items="items" :groups="bookingGroups" :loading="status === 'pending'" empty-text="ไม่มีงานในช่วงนี้" />
    <UAlert v-if="data && !data.complete" color="warning" title="มีงานมากกว่า 1,000 งานในช่วงนี้ แสดงไม่ครบ ลองเลือกช่วงให้สั้นลง" class="mt-3" />
  </div>
</template>

<script setup lang="ts">
import type { Project } from "~/types/api";
import type { ScheduleItem, SchedulePrefs } from "~/types/schedule";

const props = defineProps<{ name: string; defaults?: Partial<SchedulePrefs> }>();
const request = useRequestFetch();
 
const schedule = useSchedule(props.name, bookingGroups, props.defaults);
const { from, to } = schedule;
const { data, status, error, refresh } = await useAsyncData(`schedule-${props.name}`,
  () => fetchAll<Project>(request, "projects", { from: from.value, to: to.value }), { watch: [from, to] });
const items = computed<ScheduleItem[]>(() => (data.value?.items ?? []).map((job) => ({
  id: job.id, rowId: job.id, startDate: job.startDate, endDate: job.endDate, label: job.name, group: bookingGroup(job.status), to: `/projects/${job.id}`,
  hint: [bookingPeriod(job), job.customer.name, job.venue ?? job.province].filter(Boolean).join(" · "),
})));
</script>
