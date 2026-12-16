<template>
  <section class="space-y-4">
    <PageHeader title="คำขอเช่าออนไลน์" subtitle="คำขอที่ลูกค้าส่งจากแบบฟอร์มสาธารณะ">
      <template v-if="allowed" #actions><UButton to="/book" variant="outline" color="neutral" icon="solar:document-text-linear">เปิดแบบคำขอสำหรับลูกค้า</UButton></template>
    </PageHeader>
    <UAlert v-if="!allowed" color="warning" title="บัญชีนี้ไม่มีสิทธิ์ดูคำขอเช่า" />
    <template v-else>
      <UAlert v-if="fault || error" color="error" :title="fault || 'โหลดคำขอไม่สำเร็จ'" />
      <p v-if="!error && !rows.length" class="text-muted">ยังไม่มีคำขอเช่าในหน้านี้</p>
      <UCard v-for="row in rows" :key="row.id">
        <div class="flex flex-wrap justify-between gap-3">
          <div>
            <h2 class="font-semibold">{{ row.name }}</h2>
            <p class="text-sm text-muted">{{ row.email }} <span v-if="row.phone">· {{ row.phone }}</span></p>
            <p>{{ dates.formatRange(new Date(row.startDate), new Date(row.endDate)) }}</p>
            <p class="whitespace-pre-wrap break-words text-sm">{{ row.description }}</p>
          </div>
          <USelect :model-value="row.status" :items="options" aria-label="สถานะคำขอ" :disabled="Boolean(saving) || !can('booking-requests', 'write')" @update:model-value="setStatus(row, $event)" />
        </div>
      </UCard>
      <div v-if="page > 1 || rows.length >= 50" class="flex items-center gap-2">
        <UButton variant="soft" :disabled="page === 1" @click="page--">ก่อนหน้า</UButton>
        <span>หน้า {{ page }}</span>
        <UButton variant="soft" :disabled="rows.length < 50" @click="page++">ถัดไป</UButton>
      </div>
    </template>
  </section>
</template>

<script setup lang="ts">
type Status = "NEW" | "CONTACTED" | "CLOSED";
interface BookingRequest {
  id: string; name: string; email: string; phone: string | null;
  description: string; startDate: string; endDate: string; status: Status;
}

useHead({ title: "คำขอเช่าออนไลน์" });
const { can } = useCan();
const allowed = computed(() => can("booking-requests"));
const fetchRequest = useRequestFetch();
const page = ref(1);
const saving = ref<string>();
const fault = ref("");
const { data: rows, error, refresh } = await useAsyncData("booking-requests",
  () => allowed.value ? fetchRequest<BookingRequest[]>("/api/proxy/booking-requests", { query: { page: page.value } }) : Promise.resolve([]),
  { default: () => [], watch: [page] });
const dates = new Intl.DateTimeFormat("th-TH", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Bangkok" });
const options: { label: string; value: Status }[] = [
  { label: "รอติดต่อ", value: "NEW" }, { label: "ติดต่อแล้ว", value: "CONTACTED" }, { label: "ปิดคำขอ", value: "CLOSED" },
];

const setStatus = async (row: BookingRequest, status: Status) => {
  saving.value = row.id;
  fault.value = "";
  try {
    await fetchRequest(`/api/proxy/booking-requests/${encodeURIComponent(row.id)}`, { method: "PATCH", body: { status } });
    await refresh();
  } catch {
    fault.value = "บันทึกสถานะไม่สำเร็จ";
  } finally {
    saving.value = undefined;
  }
};
</script>
