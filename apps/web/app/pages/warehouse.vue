<template>
  <div class="space-y-5">
    <PageHeader title="งานคลังสินค้า" subtitle="จัดของ · เบิกออก · รับคืน · ติดตามของค้าง">
      <template #actions>
        <UButton to="/scanner/labels" variant="outline" color="neutral" icon="solar:qr-code-linear">พิมพ์ฉลาก QR</UButton>
        <UButton to="/scanner" icon="solar:scanner-linear">สแกนเนอร์</UButton>
      </template>
    </PageHeader>
    <PageKpis page="warehouse" />

    <ErrorState v-if="error" message="โหลดบอร์ดงานคลังไม่สำเร็จ" @retry="refresh()" />
    <template v-else>
      <p class="text-sm text-muted">{{ jobs.length }} งาน · เริ่มภายใน 14 วัน / ยังมีของออก / คืนภายใน 7 วัน<span v-if="canWrite" class="hidden lg:inline"> · ลากการ์ดเพื่อเปลี่ยนขั้นตอน หรือใช้เมนู ⋯</span></p>

      <USelect v-model="mobileStage" :items="stages.map((stage) => ({ value: stage.key, label: `${stage.label} (${byStage(stage.key).length})` }))" aria-label="ขั้นตอน" size="lg" class="w-full md:hidden" />

      <div class="md:-mx-1 md:flex md:gap-3 md:overflow-x-auto md:px-1 md:pb-3">
        <section
          v-for="stage in stages"
          :key="stage.key"
          class="rounded-2xl md:block md:w-64 md:shrink-0 md:bg-muted md:p-2"
          :class="[mobileStage !== stage.key && 'hidden', over === stage.key && 'ring-2 ring-primary']"
          :aria-label="stage.label"
          @dragover.prevent="over = stage.key"
          @dragleave="over = ''"
          @drop.prevent="drop(stage.key)"
        >
          <h2 class="mb-2 hidden items-center justify-between rounded-xl px-3 py-2 text-sm font-semibold md:flex" :class="stage.tone">{{ stage.label }}<span class="tabular-nums">{{ byStage(stage.key).length }}</span></h2>
          <p v-if="!byStage(stage.key).length" class="rounded-xl border border-dashed border-default px-3 py-8 text-center text-xs text-muted">ไม่มีงานในขั้นนี้</p>
          <ul class="space-y-2">
            <li
              v-for="job in byStage(stage.key)"
              :key="job.id"
              class="panel p-3 text-sm"
              :class="[isLate(job) && 'border-error', canWrite && 'md:cursor-grab']"
              :draggable="canWrite"
              @dragstart="dragged = job"
              @dragend="dragged = undefined; over = ''"
            >
              <div class="flex items-start justify-between gap-2">
                <NuxtLink :to="`/projects/${job.id}`" class="min-w-0 font-semibold leading-snug text-highlighted hover:underline"><span class="block font-mono text-xs font-normal text-primary">{{ job.code }}</span>{{ job.name }}</NuxtLink>
                <UDropdownMenu v-if="canWrite" :items="stageMenu(job)"><UButton icon="solar:menu-dots-linear" variant="ghost" color="neutral" size="sm" :aria-label="`เปลี่ยนขั้นตอน ${job.name}`" /></UDropdownMenu>
              </div>
              <p class="truncate text-xs text-muted">{{ job.customer.name }}</p>
              <p class="mt-2 text-xs text-toned">{{ formatDateTime(job.startDate) }}<br>ถึง {{ formatDateTime(job.endDate) }}</p>
              <div v-for="bar in progress(job)" :key="bar.label" class="mt-2 text-xs">
                <div class="flex justify-between"><span>{{ bar.label }}</span><span class="tabular-nums">{{ bar.value }}/{{ job.total }}</span></div>
                <div class="mt-1 h-1.5 overflow-hidden rounded-full bg-accented"><div class="h-full rounded-full bg-success" :style="{ width: `${job.total ? bar.value / job.total * 100 : 0}%` }" /></div>
              </div>
              <UBadge v-if="isLate(job)" color="error" variant="subtle" class="mt-2 rounded-full">เกินกำหนดคืน · ค้าง {{ job.checkedOut - job.returned }} ชิ้น</UBadge>
            </li>
          </ul>
        </section>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import type { DropdownMenuItem } from "@nuxt/ui";

interface Job { id: string; code: string; name: string; status: string; startDate: string; endDate: string; warehouseStage: string; customer: { name: string }; total: number; checkedOut: number; returned: number }

useHead({ title: "งานคลังสินค้า" });
const { can } = useCan();
const { formatDateTime } = useFormat();
const toast = useToast();
const canWrite = computed(() => can("inventory", "write"));

const stages = [
  { key: "BOOKED", label: "จองแล้ว", tone: "kpi-primary" }, { key: "PICKING", label: "กำลังจัดของ", tone: "kpi-warning" },
  { key: "PACKED", label: "แพ็กแล้ว", tone: "kpi-primary" }, { key: "LOADED", label: "ขึ้นรถแล้ว", tone: "kpi-primary" },
  { key: "OUT", label: "เบิกออก", tone: "kpi-secondary" }, { key: "RETURNED", label: "รับคืนแล้ว", tone: "kpi-secondary" },
  { key: "INSPECTED", label: "ตรวจสภาพแล้ว", tone: "kpi-success" }, { key: "READY", label: "พร้อมใช้งาน", tone: "kpi-success" },
];

const { data: jobs, error, refresh } = await useFetch<Job[]>("/api/proxy/inventory/board", { default: () => [] });
const byStage = (key: string) => jobs.value.filter((job) => job.warehouseStage === key);
const mobileStage = ref(stages.find((stage) => byStage(stage.key).length)?.key ?? "BOOKED");
const isLate = (job: Job) => job.checkedOut > job.returned && Date.parse(job.endDate) < Date.now();
const progress = (job: Job) => [{ label: "เบิกออก", value: job.checkedOut }, ...(job.checkedOut ? [{ label: "รับคืน", value: job.returned }] : [])];

const dragged = ref<Job>();
const over = ref("");
const move = async (job: Job, stage: string) => {
  const previous = job.warehouseStage;
  if (previous === stage) return;
  job.warehouseStage = stage;
  try {
    await $fetch(`/api/proxy/inventory/board/${encodeURIComponent(job.id)}`, { method: "PATCH", body: { stage } });
  } catch (cause) {
    job.warehouseStage = previous;
    toast.add({ title: (cause as { data?: { message?: string } }).data?.message ?? "เปลี่ยนขั้นตอนไม่สำเร็จ", color: "error" });
  }
};
const drop = (stage: string) => {
  over.value = "";
  if (dragged.value && canWrite.value) void move(dragged.value, stage);
};
const stageMenu = (job: Job): DropdownMenuItem[][] => [
  [
    { label: "สแกนเบิกออก", icon: "solar:upload-linear", to: `/scanner?mode=out&project=${job.id}`, disabled: job.checkedOut >= job.total },
    { label: "สแกนรับคืน", icon: "solar:download-linear", to: `/scanner?mode=in&project=${job.id}`, disabled: job.checkedOut <= job.returned },
  ],
  stages.map((stage) => ({ label: stage.label, disabled: stage.key === job.warehouseStage, onSelect: () => { void move(job, stage.key); } })),
];
</script>
