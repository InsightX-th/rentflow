<template>
  <div class="space-y-5">
    <PageHeader :title="config.title" :subtitle="config.subtitle">
      <template v-if="canWrite && tab === 'schedule'" #actions><UButton icon="solar:add-circle-linear" @click="table?.create({})">{{ config.createLabel }}</UButton></template>
    </PageHeader>
    <UTabs v-model="tab" :items="tabs" :content="false" variant="link" class="w-full" />
    <template v-if="tab === 'schedule'">
      <ErrorState v-if="error" message="โหลดตารางทีมงานไม่สำเร็จ" @retry="refresh()" />
      <ScheduleView
        v-else :schedule="schedule" title="ตารางทีมงาน" :rows="rows" :items="items" :groups="groups" :sources="sources" :editable="canWrite" :loading="status === 'pending'"
        :active-filters="Number(mine) + Number(role !== 'ALL')" empty-text="ยังไม่มีใครถูกจัดงานในช่วงนี้" @create="create" @move="move" @open="open" @reset="mine = false; role = 'ALL'"
      >
        <template #filters>
          <USelect v-model="role" :items="roles" aria-label="หน้าที่" class="w-full" />
          <USwitch v-model="mine" label="เฉพาะงานของฉัน" />
        </template>
      </ScheduleView>
    </template>
    <OperationsTable v-show="tab === 'list'" ref="table" :config="config" embedded @saved="refresh()" />
  </div>
</template>

<script setup lang="ts">
import { operations, type OperationRecord } from "~/config/operations";
import type { ScheduleCell, ScheduleItem, ScheduleMove } from "~/types/schedule";
import type { Paginated, Project } from "~/types/api";

interface Shift extends OperationRecord {
  projectId: string; userId: string; role: string; status: string; startDate: string; endDate: string; notes: string | null; dailyRate?: string;
  user: { id: string; name: string }; project: { id: string; name: string };
}

const config = operations.crew!;
useHead({ title: config.title });
const { can } = useCan();
const { user } = useAuth();
const { formatDateTime } = useFormat();
const { run } = useAction();
const request = useRequestFetch();
const canWrite = computed(() => can("team", "write"));
const { tab, tabs } = useTabs([{ label: "ตาราง", value: "schedule", icon: "solar:calendar-linear" }, { label: "รายการ", value: "list", icon: "solar:list-linear" }]);
const table = useTemplateRef<{ create: (defaults: Record<string, string>) => void; edit: (row: OperationRecord) => void; refresh: () => void }>("table");

const mine = ref(false);
const role = ref("ALL");
const roles = [{ label: "ทุกหน้าที่", value: "ALL" }, { label: "ทีมงาน", value: "CREW" }, { label: "ช่างเทคนิค", value: "TECHNICIAN" }, { label: "คนขับ", value: "DRIVER" }];
const groups = [
  { key: "ACCEPTED", label: "ตอบรับแล้ว", tone: "bg-[#00793f] text-white" }, { key: "PENDING", label: "รอตอบรับ", tone: "bg-warning text-[#2b2800]" },
  { key: "DECLINED", label: "ไม่ว่าง", tone: "bg-accented text-toned line-through" },
];
const schedule = useSchedule("crew", groups, { layout: "timeline", range: "fortnight" });
const { from, to } = schedule;

const { data, status, error, refresh } = await useAsyncData("crew-schedule", async () => {
  const [shifts, members, projects] = await Promise.all([
    fetchWindow(request, "team", from.value, to.value) as Promise<Shift[]>,
    canWrite.value ? request<{ id: string; name: string }[]>("/api/proxy/team/members") : [],
    canWrite.value && can("projects") ? request<Paginated<Project>>("/api/proxy/projects", { query: { from: dayKey(new Date()), to: addDays(dayKey(new Date()), 60), pageSize: 100 } }) : null,
  ]);
  return { shifts, members, projects: (projects?.items ?? []).filter((item) => !["CANCELLED", "COMPLETED"].includes(item.status)) };
}, { watch: [from, to], default: () => ({ shifts: [], members: [], projects: [] }) });

const shifts = computed(() => data.value.shifts.filter((row) => (role.value === "ALL" || row.role === role.value) && (!mine.value || row.userId === user.value?.id)));
/** Planners see everyone, free people included; the rest see whoever has a job. */
const rows = computed(() => {
  const people = new Map([...data.value.members.map((person) => [person.id, person.name] as const), ...data.value.shifts.map((row) => [row.userId, row.user.name] as const)]);
  const busy = new Set(shifts.value.map((row) => row.userId));
  return [...people].filter(([id]) => mine.value ? id === user.value?.id : role.value === "ALL" || busy.has(id))
    .map(([id, label]) => ({ id, label, sub: busy.has(id) ? `${shifts.value.filter((row) => row.userId === id).length} งาน` : "ว่าง" }))
    .sort((a, b) => a.label.localeCompare(b.label, "th"));
});
const items = computed<ScheduleItem[]>(() => {
  const spans = shifts.value.map((row) => ({ id: row.id, rowId: row.userId, startDate: row.startDate, endDate: row.endDate }));
  const conflicts = clashes(spans.filter((_, index) => shifts.value[index]?.status !== "DECLINED"));
  return shifts.value.map((row, index) => ({
    ...spans[index]!, label: row.project.name, full: `${row.user.name} · ${row.project.name}`, group: row.status, conflict: conflicts.has(row.id),
    hint: `${row.project.name} · ${formatDateTime(row.startDate)} – ${formatDateTime(row.endDate)}`,
  }));
});
const sources = computed(() => data.value.projects.map((item) => ({ id: item.id, label: item.name, sub: bookingPeriod(item) })));

const create = ({ rowId, day, sourceId }: ScheduleCell) => {
  const project = data.value.projects.find((item) => item.id === sourceId);
  // Dropped inside the job: take its whole period. Otherwise one working day where it landed.
  const inside = project && dayKey(project.startDate) <= day && dayKey(project.endDate) >= day;
  table.value?.create({
    ...(rowId ? { userId: rowId } : {}), ...(project ? { projectId: project.id } : {}),
    startDate: inside ? thaiField(project.startDate) : `${day}T09:00`, endDate: inside ? thaiField(project.endDate) : `${day}T18:00`,
  });
};
const open = (id: string) => {
  const row = shifts.value.find((item) => item.id === id);
  if (row && canWrite.value) table.value?.edit(row);
  else if (row) void navigateTo(`/projects/${row.projectId}`);
};
const move = async ({ id, rowId, days }: ScheduleMove) => {
  const row = shifts.value.find((item) => item.id === id);
  if (!row || (!days && (!rowId || rowId === row.userId))) return;
  const { projectId, role: duty, status: answer, notes, dailyRate } = row;
  const body = { projectId, role: duty, status: answer, notes, dailyRate, userId: rowId ?? row.userId, startDate: shiftDays(row.startDate, days), endDate: shiftDays(row.endDate, days) };
  if (await run("move", () => $fetch(`/api/proxy/team/${id}`, { method: "PATCH", body }), "ย้ายงานแล้ว")) {
    await refresh();
    table.value?.refresh();
  }
};
</script>
