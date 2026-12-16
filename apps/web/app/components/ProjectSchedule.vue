<template>
  <div class="grid items-start gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
    <section class="panel p-5">
      <h2 class="font-semibold text-highlighted">กำหนดการ</h2>
      <div v-if="phases.length" class="mt-4">
        <div class="flex h-9 gap-0.5 overflow-hidden rounded-xl text-xs font-medium">
          <UTooltip v-for="phase in phases" :key="phase.label" :text="`${phase.label} · ${phase.text}`" :delay-duration="0">
            <span class="flex min-w-8 items-center justify-center truncate px-2" :class="phase.tone" :style="{ flexGrow: phase.length, flexBasis: 0 }">{{ phase.label }}</span>
          </UTooltip>
        </div>
      </div>
      <p v-else class="mt-1 text-sm text-muted">ใส่เวลาอย่างน้อย 2 ขั้น แล้วแถบเวลาจะขึ้นตรงนี้</p>
      <form class="mt-5 grid gap-4 sm:grid-cols-2" @submit.prevent="save">
        <UFormField v-for="step in steps" :key="step.key" :label="step.label" :name="step.key"><DateField v-model="form[step.key]" time :class="!canWrite && 'pointer-events-none opacity-70'" /></UFormField>
        <div v-if="canWrite" class="flex items-end justify-end"><UButton type="submit" icon="solar:diskette-linear" :loading="busy === 'save'">บันทึกกำหนดการ</UButton></div>
      </form>
    </section>
    <section class="panel p-5">
      <h2 class="mb-3 font-semibold text-highlighted">รถและทีมงาน</h2>
      <p v-if="!resources.length" class="text-sm text-muted">ยังไม่มีรอบรถหรือทีมงานในโปรเจกต์นี้</p>
      <ol v-else class="space-y-3 border-l-2 border-default pl-4">
        <li v-for="item in resources" :key="item.id" class="relative text-sm">
          <i class="absolute -left-[1.4rem] top-1 size-3 rounded-full ring-4 ring-(--panel)" :class="item.tone" />
          <p class="font-medium">{{ item.title }}</p>
          <p class="text-xs text-muted">{{ item.detail }}</p>
        </li>
      </ol>
    </section>
  </div>
</template>

<script setup lang="ts">
import type { MilestoneKey, ProjectDetail } from "~/types/api";

const props = defineProps<{ project: ProjectDetail }>();
const emit = defineEmits<{ saved: [] }>();
const { can } = useCan();
const { formatDateTime } = useFormat();
const { busy, run } = useAction();
const canWrite = computed(() => can("projects", "write"));

const steps: { key: MilestoneKey; label: string; phase: string; tone: string }[] = [
  { key: "prepareAt", label: "เริ่มเตรียมของ", phase: "เตรียมของ", tone: "bg-warning text-[#2b2800]" },
  { key: "deliverAt", label: "ส่งของ", phase: "ขนส่ง", tone: "bg-primary text-white" },
  { key: "setupAt", label: "ติดตั้ง", phase: "ติดตั้ง", tone: "bg-[#0041d9] text-white" },
  { key: "startAt", label: "เริ่มงาน", phase: "งาน", tone: "bg-[#7a24a3] text-white" },
  { key: "endAt", label: "จบงาน", phase: "เก็บของ", tone: "bg-accented" },
  { key: "teardownAt", label: "รื้อถอน", phase: "รื้อและคืน", tone: "bg-[#00793f] text-white" },
  { key: "returnAt", label: "คืนเข้าคลัง", phase: "", tone: "" },
];
/** DateField works in Thai wall-clock time. */
const toField = (value: string | undefined) => value ? new Date(Date.parse(value) + 7 * 3_600_000).toISOString().slice(0, 16) : "";
const toIso = (value: string) => new Date(`${value}:00+07:00`).toISOString();
const form = reactive(Object.fromEntries(steps.map(({ key }) => [key, ""])) as Record<MilestoneKey, string>);
watch(() => props.project.milestones, (saved) => { for (const { key } of steps) form[key] = toField(saved?.[key]); }, { immediate: true });

const phases = computed(() => {
  const set = steps.filter(({ key }) => form[key]).map((step) => ({ ...step, at: toIso(form[step.key]) }));
  return set.slice(0, -1).flatMap((step, index) => {
    const end = set[index + 1]!.at;
    const length = Date.parse(end) - Date.parse(step.at);
    return length > 0 ? [{ label: step.phase, tone: step.tone, length, text: `${formatDateTime(step.at)} – ${formatDateTime(end)}` }] : [];
  });
});
const save = async () => {
  const body = Object.fromEntries(steps.map(({ key }) => [key, form[key] ? toIso(form[key]) : null]));
  if (await run("save", () => $fetch(`/api/proxy/projects/${props.project.id}/milestones`, { method: "PUT", body }), "บันทึกกำหนดการแล้ว")) emit("saved");
};

const resources = computed(() => [
  ...props.project.trips.filter((trip) => trip.status !== "CANCELLED").map((trip) => ({
    id: trip.id, at: trip.scheduledAt, tone: "bg-primary", title: `${trip.type === "DELIVERY" ? "ส่งของ" : "รับคืน"} · ${trip.vehicle.plate}`,
    detail: `${formatDateTime(trip.scheduledAt)} · ${trip.from} → ${trip.to}`,
  })),
  ...props.project.assignments.filter((row) => row.status !== "DECLINED").map((row) => ({
    id: row.id, at: row.startDate, tone: row.status === "ACCEPTED" ? "bg-success" : "bg-warning", title: row.user.name,
    detail: `${formatDateTime(row.startDate)} – ${formatDateTime(row.endDate)}${row.status === "PENDING" ? " · รอตอบรับ" : ""}`,
  })),
].sort((a, b) => a.at.localeCompare(b.at)));
</script>
