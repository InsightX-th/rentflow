<script setup lang="ts">
import type { InventoryStock, Paginated, Rental, Warehouse } from "~/types/api";

useHead({ title: "ปฏิบัติการคลัง" });
const { can } = useCan();
const allowed = computed(() => can("inventory"));
const request = useRequestFetch();
const warehouseId = ref("__all");
const filter = ref("AVAILABLE");
const { data: warehouses, error: warehousesError } = await useAsyncData("operations-warehouses",
  () => allowed.value ? request<Warehouse[]>("/api/proxy/inventory/warehouses") : Promise.resolve([]), { default: () => [] });
const { data: stock, error: stockError, status, refresh } = await useAsyncData("operations-warehouse-stock",
  () => allowed.value ? request<InventoryStock>("/api/proxy/inventory/stock", {
    query: { warehouseId: warehouseId.value === "__all" ? undefined : warehouseId.value },
  }) : Promise.resolve({ items: [], totalUnits: 0 }), { default: () => ({ items: [], totalUnits: 0 }), watch: [warehouseId] });
const { data: rentals, error: rentalsError } = await useAsyncData("operations-warehouse-out",
  () => allowed.value ? request<Paginated<Rental>>("/api/proxy/rentals", { query: { status: "OUT", pageSize: 100 } })
    : Promise.resolve({ items: [], page: 1, pageSize: 100, total: 0 }),
  { default: () => ({ items: [], page: 1, pageSize: 100, total: 0 }) });
const overdue = computed(() => rentals.value.items.filter(rental => Date.parse(rental.endDate) < Date.now()));
const warehouseOptions = computed(() => [{ label: "ทุกคลัง", value: "__all" },
  ...warehouses.value.map(value => ({ label: value.name, value: value.id }))]);
const stockOptions = [
  { label: "พร้อมใช้", value: "AVAILABLE" }, { label: "ออกงาน", value: "OUT" },
  { label: "จองแล้ว", value: "RESERVED" }, { label: "ซ่อมบำรุง", value: "MAINTENANCE" },
];
const stockRows = computed(() => stock.value.items.filter(item => (item.byStatus[filter.value] ?? 0) > 0));
</script>

<template>
  <section class="space-y-4">
    <h1 class="text-xl font-semibold">ปฏิบัติการคลัง</h1>
    <UAlert v-if="!allowed" color="warning" title="บัญชีนี้ไม่มีสิทธิ์ดูข้อมูลคลัง" />
    <template v-else>
      <div class="flex flex-wrap gap-2">
        <UButton to="/inventory" variant="soft">สต็อกและการโอน</UButton>
        <UButton to="/scanner" variant="soft">สแกนอุปกรณ์</UButton>
        <UButton v-if="can('inventory', 'write')" to="/scanner/loadout" variant="soft">เบิกออกงาน</UButton>
      </div>
      <UCard>
        <div class="mb-4 flex flex-wrap items-end gap-3">
          <UFormField label="คลัง"><USelect v-model="warehouseId" :items="warehouseOptions" :disabled="Boolean(warehousesError)" /></UFormField>
          <UFormField label="สถานะ"><USelect v-model="filter" :items="stockOptions" /></UFormField>
          <span class="text-sm text-muted">รวม {{ stock.totalUnits }} ชิ้น</span>
        </div>
        <UAlert v-if="warehousesError" color="warning" title="โหลดรายชื่อคลังไม่สำเร็จ" />
        <div v-if="stockError" class="space-y-2">
          <UAlert color="error" title="โหลดสต็อกไม่สำเร็จ" /><UButton variant="soft" @click="refresh()">ลองใหม่</UButton>
        </div>
        <p v-else-if="status === 'pending'">กำลังโหลดสต็อก…</p>
        <p v-else-if="!stockRows.length" class="text-muted">ไม่มีอุปกรณ์ในสถานะนี้</p>
        <ul v-else class="divide-y divide-default">
          <li v-for="item in stockRows" :key="item.equipment.id" class="flex items-center justify-between gap-3 py-2">
            <NuxtLink :to="`/catalog/${item.equipment.id}`" class="text-primary">{{ item.equipment.name }}</NuxtLink>
            <span>{{ item.byStatus[filter] }} ชิ้น</span>
          </li>
        </ul>
      </UCard>
      <UCard>
        <h2 class="mb-2 font-semibold">งานเลยกำหนดคืนทุกคลัง</h2>
        <UAlert v-if="rentalsError" color="error" title="โหลดงานค้างคืนไม่สำเร็จ" />
        <p v-else-if="!overdue.length" class="text-muted">ไม่มีงานเลยกำหนดคืนในรายการล่าสุด</p>
        <ul v-else class="divide-y divide-default">
          <li v-for="rental in overdue" :key="rental.id" class="py-2">
            <NuxtLink :to="`/rentals/${rental.id}`" class="text-primary">{{ rental.equipment?.name ?? rental.id }}</NuxtLink> · {{ rental.qty }} ชิ้น
          </li>
        </ul>
        <p v-if="rentals.total > rentals.items.length" class="mt-2 text-sm text-muted">แสดงจากงานออกเช่า 100 รายการล่าสุด</p>
      </UCard>
    </template>
  </section>
</template>
