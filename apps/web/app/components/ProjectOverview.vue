<template>
  <div class="grid items-start gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
    <section class="panel p-5">
      <h2 class="mb-4 font-semibold text-highlighted">ข้อมูลโปรเจกต์</h2>
      <dl class="grid gap-x-6 gap-y-4 sm:grid-cols-2">
        <div v-for="item in details" :key="item.label">
          <dt class="text-xs text-muted">{{ item.label }}</dt>
          <dd class="mt-0.5 text-sm font-medium"><NuxtLink v-if="item.to" :to="item.to" class="text-primary hover:underline">{{ item.value }}</NuxtLink><template v-else>{{ item.value || "—" }}</template></dd>
        </div>
      </dl>
      <div v-if="project.notes" class="mt-4 border-t border-default pt-4">
        <p class="text-xs text-muted">หมายเหตุ</p>
        <p class="mt-1 whitespace-pre-line text-sm">{{ project.notes }}</p>
      </div>
    </section>
    <div class="space-y-4">
      <section v-if="can('rentals')" class="panel p-5">
        <div class="flex items-center justify-between gap-2"><h2 class="font-semibold text-highlighted">ความพร้อมอุปกรณ์</h2><UButton variant="link" class="p-0" @click="emit('tab', 'equipment')">ดูรายการ</UButton></div>
        <p v-if="!total" class="mt-3 text-sm text-muted">ยังไม่ได้จองอุปกรณ์</p>
        <template v-else>
          <p class="mt-2 text-sm text-muted">จองไว้ {{ total }} ชิ้น · {{ stageLabels[project.warehouseStage] ?? project.warehouseStage }}</p>
          <div class="mt-3 flex h-2.5 gap-0.5 overflow-hidden rounded-full bg-elevated" aria-hidden="true"><i v-for="part in parts.filter((item) => item.qty)" :key="part.label" :class="part.tone" :style="{ flex: part.qty }" /></div>
          <ul class="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs"><li v-for="part in parts" :key="part.label" class="flex items-center gap-1.5"><i class="size-2.5 rounded-full" :class="part.tone" />{{ part.label }} {{ part.qty }}</li></ul>
        </template>
      </section>
      <section v-if="project.invoices" class="panel p-5">
        <div class="flex items-center justify-between gap-2"><h2 class="font-semibold text-highlighted">สรุปการเงิน</h2><UButton variant="link" class="p-0" @click="emit('tab', 'finance')">ดูรายละเอียด</UButton></div>
        <dl class="mt-3 space-y-1.5 text-sm">
          <div v-if="project.budget" class="flex justify-between gap-3"><dt class="text-muted">งบประมาณ</dt><dd class="tabular-nums">{{ formatMoney(project.budget) }}</dd></div>
          <div class="flex justify-between gap-3"><dt class="text-muted">ออกใบแจ้งหนี้</dt><dd class="tabular-nums">{{ formatMoney(invoiced) }}</dd></div>
          <div class="flex justify-between gap-3"><dt class="text-muted">รับชำระแล้ว</dt><dd class="tabular-nums">{{ formatMoney(paid) }}</dd></div>
          <div class="flex justify-between gap-3 border-t border-default pt-1.5 font-semibold"><dt>ค้างชำระ</dt><dd class="tabular-nums" :class="invoiced > paid && 'text-error'">{{ formatMoney(invoiced - paid) }}</dd></div>
        </dl>
      </section>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { ProjectDetail } from "~/types/api";

const props = defineProps<{ project: ProjectDetail }>();
const emit = defineEmits<{ tab: [name: string] }>();
const { can } = useCan();
const { formatMoney, formatDateTime } = useFormat();

const details = computed(() => [
  { label: "ลูกค้า", value: props.project.customer.name, to: can("customers") ? `/customers/${props.project.customerId}` : undefined },
  { label: "ผู้จัดการโปรเจกต์", value: props.project.manager?.name },
  { label: "เริ่ม", value: formatDateTime(props.project.startDate) }, { label: "สิ้นสุด", value: formatDateTime(props.project.endDate) },
  { label: "สถานที่", value: props.project.venue }, { label: "จังหวัด", value: props.project.province },
]);
const count = (status: string) => props.project.reservations.filter((row) => row.status === status).reduce((sum, row) => sum + row.qty, 0);
const parts = computed(() => [
  { label: "รอเบิก", qty: count("RESERVED"), tone: "bg-warning" }, { label: "ออกงานอยู่", qty: count("OUT"), tone: "bg-primary" },
  { label: "คืนแล้ว", qty: count("RETURNED"), tone: "bg-success" },
]);
const total = computed(() => parts.value.reduce((sum, part) => sum + part.qty, 0));
const stageLabels: Record<string, string> = {
  BOOKED: "รอจัดของ", PICKING: "กำลังจัดของ", PACKED: "แพ็กแล้ว", LOADED: "ขึ้นรถแล้ว", OUT: "ออกงานอยู่", RETURNED: "รับคืนแล้ว", INSPECTED: "ตรวจสภาพแล้ว", READY: "พร้อมใช้อีกครั้ง",
};
const billed = computed(() => (props.project.invoices ?? []).filter((row) => !["DRAFT", "CANCELLED"].includes(row.status)));
const invoiced = computed(() => billed.value.reduce((sum, row) => sum + Number(row.total), 0));
const paid = computed(() => billed.value.reduce((sum, row) => sum + Number(row.paid), 0));
</script>
