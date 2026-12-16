<template>
  <div class="space-y-5">
    <PageHeader :title="config.title" :subtitle="config.subtitle">
      <template v-if="canWrite && tab === 'schedule'" #actions><UButton icon="solar:add-circle-linear" @click="table?.create({})">{{ config.createLabel }}</UButton></template>
    </PageHeader>
    <PageKpis page="transport" />
    <UTabs v-model="tab" :items="tabs" :content="false" variant="link" class="w-full" />
    <template v-if="tab === 'schedule'">
      <ErrorState v-if="error" message="โหลดตารางรถไม่สำเร็จ" @retry="refresh()" />
      <ScheduleView
        v-else :schedule="schedule" title="ตารางรถ" :rows="rows" :items="items" :groups="groups" :sources="sources" :editable="canWrite" :loading="status === 'pending'"
        empty-text="ยังไม่มีรถ เพิ่มรถที่แท็บ “รถ”" @create="create" @move="move" @open="open"
      />
    </template>
    <OperationsTable v-show="tab === 'trips'" ref="table" :config="trips" embedded :revision="revision" @saved="refresh()" />
    <OperationsTable v-if="tab === 'vehicles'" :config="operations.vehicles!" embedded @saved="refresh(); revision++" />
  </div>
</template>

<script setup lang="ts">
import { operations, type OperationRecord } from "~/config/operations";
import type { ScheduleCell, ScheduleItem, ScheduleMove } from "~/types/schedule";
import type { Paginated, Project } from "~/types/api";

interface Trip extends OperationRecord {
  vehicleId: string; projectId: string | null; type: string; scheduledAt: string; from: string; to: string; status: string; notes: string | null;
  distanceKm: number | null; cost?: string; project: { id: string; name: string } | null;
}

const config = operations.transport!;
const trips = { ...config, title: "เที่ยวรถ", kpis: undefined };
useHead({ title: config.title });
const { can } = useCan();
const { formatDateTime } = useFormat();
const { run } = useAction();
const request = useRequestFetch();
const canWrite = computed(() => can("transport", "write"));
const { tab, tabs } = useTabs([
  { label: "ตารางรถ", value: "schedule", icon: "solar:calendar-linear" }, { label: "เที่ยวรถ", value: "trips", icon: "solar:route-linear" },
  { label: "รถ", value: "vehicles", icon: "solar:delivery-linear" },
]);
const table = useTemplateRef<{ create: (defaults: Record<string, string>) => void; edit: (row: OperationRecord) => void }>("table");
const revision = ref(0);

const groups = [
  { key: "DELIVERY", label: "ส่งของ", tone: "bg-primary text-white" }, { key: "RETURN", label: "รับคืน", tone: "bg-[#7a24a3] text-white" },
  { key: "CANCELLED", label: "ยกเลิก", tone: "bg-accented text-toned line-through" },
];
const schedule = useSchedule("transport", groups, { layout: "timeline", range: "fortnight" });
const { from, to } = schedule;

const { data, status, error, refresh } = await useAsyncData("transport-schedule", async () => {
  const [found, vehicles, projects] = await Promise.all([
    fetchWindow(request, "transport", from.value, to.value) as Promise<Trip[]>,
    request<{ id: string; plate: string; name: string }[]>("/api/proxy/transport/vehicles"),
    canWrite.value && can("projects") ? request<Paginated<Project>>("/api/proxy/projects", { query: { from: dayKey(new Date()), to: addDays(dayKey(new Date()), 60), pageSize: 100 } }) : null,
  ]);
  return { found, vehicles, projects: (projects?.items ?? []).filter((item) => !["CANCELLED", "COMPLETED"].includes(item.status)) };
}, { watch: [from, to], default: () => ({ found: [], vehicles: [], projects: [] }) });

const rows = computed(() => data.value.vehicles.map(({ id, plate, name }) => ({ id, label: plate, sub: name })));
const plates = computed(() => new Map(data.value.vehicles.map(({ id, plate }) => [id, plate])));
const items = computed<ScheduleItem[]>(() => {
  const spans = data.value.found.map((row) => ({ id: row.id, rowId: row.vehicleId, startDate: row.scheduledAt, endDate: row.scheduledAt }));
  // Trips have no length, so two on the same vehicle within two hours count as a clash.
  const conflicts = clashes(spans.filter((_, index) => data.value.found[index]?.status !== "CANCELLED"), 2);
  return data.value.found.map((row, index) => ({
    ...spans[index]!, label: `${thaiField(row.scheduledAt).slice(11)} ${row.project?.name ?? row.to}`,
    full: `${thaiField(row.scheduledAt).slice(11)} ${plates.value.get(row.vehicleId) ?? ""} · ${row.project?.name ?? row.to}`,
    conflict: conflicts.has(row.id), group: row.status === "CANCELLED" ? "CANCELLED" : row.type,
    hint: `${row.type === "DELIVERY" ? "ส่งของ" : "รับคืน"} · ${formatDateTime(row.scheduledAt)} · ${row.from} → ${row.to}`,
  }));
});
const sources = computed(() => data.value.projects.map((item) => ({ id: item.id, label: item.name, sub: bookingPeriod(item) })));

const create = ({ rowId, day, sourceId }: ScheduleCell) => {
  const project = data.value.projects.find((item) => item.id === sourceId);
  table.value?.create({ ...(rowId ? { vehicleId: rowId } : {}), scheduledAt: `${day}T09:00`, ...(project ? { projectId: project.id, to: project.venue ?? "" } : {}) });
};
const open = (id: string) => {
  const row = data.value.found.find((item) => item.id === id);
  if (row && canWrite.value) table.value?.edit(row);
};
const move = async ({ id, rowId, days }: ScheduleMove) => {
  const row = data.value.found.find((item) => item.id === id);
  if (!row || (!days && (!rowId || rowId === row.vehicleId))) return;
  const { projectId, type, from: origin, to, status: state, notes, distanceKm, cost } = row;
  const body = { projectId, type, from: origin, to, status: state, notes, distanceKm, cost, vehicleId: rowId ?? row.vehicleId, scheduledAt: shiftDays(row.scheduledAt, days) };
  if (await run("move", () => $fetch(`/api/proxy/transport/${id}`, { method: "PATCH", body }), "ย้ายเที่ยวรถแล้ว")) {
    revision.value++;
    await refresh();
  }
};
</script>
