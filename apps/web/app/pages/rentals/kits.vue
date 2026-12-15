<template>
  <section class="space-y-4">
    <PageHeader title="จองแพ็กเกจอุปกรณ์">
      <template #actions><UButton to="/rentals" variant="soft">กลับรายการจอง</UButton></template>
    </PageHeader>
    <UAlert v-if="!can('rentals', 'write')" color="warning" title="บัญชีนี้ไม่มีสิทธิ์จองอุปกรณ์" />
    <template v-else-if="booked.length">
      <UAlert color="success" :title="`จองอุปกรณ์ในแพ็กเกจแล้ว ${booked.length} รายการ`" />
      <UButton :to="`/rentals/${booked[0]}`" variant="soft">เปิดรายการแรก</UButton>
      <UButton variant="ghost" @click="booked = []">จองรายการใหม่</UButton>
    </template>
    <UCard v-else>
      <form class="space-y-4" @submit.prevent="book">
        <UAlert v-if="fault" color="error" :title="fault" />
        <div class="grid gap-3 sm:grid-cols-2">
          <UFormField label="แพ็กเกจ" required><USelect v-model="kitId" :items="kits.map(row => ({ label: row.name, value: row.id }))" class="w-full" /></UFormField>
          <UFormField label="โปรเจกต์" required><USelect v-model="projectId" :items="options" class="w-full" /></UFormField>
          <UFormField label="เริ่มใช้งาน" required><UInput v-model="startDate" type="datetime-local" required class="w-full" /></UFormField>
          <UFormField label="คืนอุปกรณ์" required><UInput v-model="endDate" type="datetime-local" required class="w-full" /></UFormField>
          <UFormField label="จำนวนชุด" required><UInput v-model="qty" type="number" min="1" max="10000" required /></UFormField>
        </div>
        <ul v-if="selected" class="space-y-1 text-sm">
          <li v-for="item in selected.items" :key="item.equipmentId">{{ item.equipment.name }} · {{ item.quantity * Number(qty) }} ชิ้น</li>
        </ul>
        <UButton type="submit" :loading="busy" :disabled="!selected || !projectId">จองอุปกรณ์ทั้งชุด</UButton>
      </form>
    </UCard>
  </section>
</template>

<script setup lang="ts">
interface Kit { id: string; name: string; items: { equipmentId: string; quantity: number; equipment: { name: string } }[] }
interface ProjectRow { id: string; name: string; status: string }

useHead({ title: "จองแพ็กเกจอุปกรณ์" });
const { can } = useCan();
const route = useRoute();
const { data: kits } = await useFetch<Kit[]>("/api/proxy/catalog/kits", { default: () => [] });
const { data: projects } = await useFetch<{ items: ProjectRow[] }>("/api/proxy/projects", { query: { pageSize: 100 }, default: () => ({ items: [] }) });
const kitId = ref(typeof route.query.kit === "string" ? route.query.kit : "");
const projectId = ref("");
const startDate = ref("");
const endDate = ref("");
const qty = ref(1);
const busy = ref(false);
const fault = ref("");
const booked = ref<string[]>([]);
const selected = computed(() => kits.value.find(row => row.id === kitId.value));
const options = computed(() => projects.value.items.filter(row => !["COMPLETED", "CANCELLED"].includes(row.status)).map(row => ({ value: row.id, label: row.name })));

const book = async () => {
  if (busy.value || !kitId.value || !projectId.value) return;
  const start = new Date(startDate.value);
  const end = new Date(endDate.value);
  fault.value = "";
  if (!(start < end)) {
    fault.value = "วันคืนต้องอยู่หลังวันเริ่ม";
    return;
  }
  busy.value = true;
  try {
    const result = await $fetch<{ items: { id: string }[] }>("/api/proxy/rentals/kits", { method: "POST", body: {
      kitId: kitId.value, projectId: projectId.value, qty: Number(qty.value), startDate: start.toISOString(), endDate: end.toISOString(),
    } });
    booked.value = result.items.map(item => item.id);
  } catch (cause) {
    const error = cause as { data?: { message?: string | string[] }; statusCode?: number };
    fault.value = error.statusCode === 409 ? "จองทั้งชุดไม่สำเร็จ กรุณาเช็กจำนวนอุปกรณ์และช่วงเวลาในโปรเจกต์"
      : typeof error.data?.message === "string" ? error.data.message : "บันทึกการจองไม่สำเร็จ";
  } finally {
    busy.value = false;
  }
};
</script>
