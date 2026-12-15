<script setup lang="ts">
interface OperationsOverview {
  shortageCount: number;
  shortages: { id: string; name: string; quantity: number }[];
  overdueCount: number;
  overdue: { id: string; equipment: { name: string }; endDate: string }[];
  scheduleCount: number;
  schedule: { id: string; equipment: string; project: string; day: string; type: "IN" | "OUT" }[];
}
const { formatDate } = useFormat();
const { data, status, error, refresh } = await useFetch<OperationsOverview>("/api/proxy/dashboard/operations");
</script>

<template>
  <section class="space-y-3">
    <h2 class="text-lg font-semibold">รายการที่ต้องจัดการ</h2>
    <ErrorState v-if="error" message="โหลดข้อมูลปฏิบัติการไม่สำเร็จ" @retry="refresh" />
    <p v-else-if="status === 'pending'" role="status">กำลังโหลด…</p>
    <div v-else-if="data" class="grid gap-3 lg:grid-cols-3">
      <UCard>
        <h3 class="mb-2 font-semibold">อุปกรณ์เสี่ยงขาดใน 14 วัน ({{ data.shortageCount }})</h3>
        <p v-if="!data.shortages.length" class="text-sm text-muted">ไม่พบอุปกรณ์ขาด</p>
        <ul v-else class="space-y-2">
          <li v-for="item in data.shortages" :key="item.id">
            <NuxtLink :to="`/catalog/${item.id}`" class="text-primary">{{ item.name }}</NuxtLink> · ขาด {{ item.quantity }} ชิ้น
          </li>
        </ul>
        <NuxtLink to="/planning" class="mt-3 inline-block text-sm text-primary">วางแผนอุปกรณ์</NuxtLink>
      </UCard>
      <UCard>
        <h3 class="mb-2 font-semibold">เลยกำหนดคืน ({{ data.overdueCount }})</h3>
        <p v-if="!data.overdue.length" class="text-sm text-muted">ไม่มีรายการค้างคืน</p>
        <ul v-else class="space-y-2">
          <li v-for="item in data.overdue" :key="item.id">
            <NuxtLink :to="`/rentals/${item.id}`" class="text-primary">{{ item.equipment.name }}</NuxtLink> · {{ formatDate(item.endDate) }}
          </li>
        </ul>
      </UCard>
      <UCard>
        <h3 class="mb-2 font-semibold">รับส่งใน 7 วัน ({{ data.scheduleCount }})</h3>
        <p v-if="!data.schedule.length" class="text-sm text-muted">ไม่มีนัดรับส่งตามรายการจอง</p>
        <ul v-else class="space-y-2">
          <li v-for="item in data.schedule" :key="`${item.id}:${item.type}`" class="text-sm">
            <NuxtLink :to="`/rentals/${item.id}`" class="text-primary">{{ item.type === "IN" ? "รับคืน" : "ส่ง" }} {{ item.equipment }}</NuxtLink>
            <p class="text-muted">{{ item.project }} · {{ formatDate(item.day) }}</p>
          </li>
        </ul>
        <NuxtLink to="/timeline" class="mt-3 inline-block text-sm text-primary">ไทม์ไลน์การจอง</NuxtLink>
      </UCard>
    </div>
  </section>
</template>
