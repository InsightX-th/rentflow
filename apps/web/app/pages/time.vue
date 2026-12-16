<template>
  <div class="space-y-6">
    <UCard v-if="can('time', 'write')">
      <UAlert v-if="fault || error" :title="fault || 'ตรวจสถานะเข้างานไม่สำเร็จ'" color="error" class="mb-3" />
      <p v-if="active.entry" class="mb-3">ลงเวลาเข้างานแล้ว</p>
      <div v-else class="mb-4 flex flex-wrap items-end gap-3">
        <UFormField label="โปรเจกต์"><USelect v-model="projectId" :items="intervals" /></UFormField>
        <UFormField label="หมายเหตุ"><UInput v-model="notes" maxlength="2000" /></UFormField>
      </div>
      <UButton :loading="busy" :disabled="Boolean(error)" @click="clock">
        {{ active.entry ? "ลงเวลาออกงาน" : "ลงเวลาเข้างาน" }}
      </UButton>
      <UButton v-if="error" variant="soft" color="neutral" @click="refresh()">ตรวจสถานะใหม่</UButton>
    </UCard>
    <OperationsTable :config="operations.time!" :revision="revision" />
  </div>
</template>

<script setup lang="ts">
import { operations } from "~/config/operations";

useHead({ title: "บันทึกเวลาทำงาน" });
const request = useRequestFetch();
const { can } = useCan();
const busy = ref(false);
const notes = ref("");
const projectId = ref("__none");
const revision = ref(0);
const fault = ref("");
const { data: active, error, refresh } = await useAsyncData("time-active", () =>
  request<{ id: string; clockIn: string } | null>("/api/proxy/time/active").then(data => ({ entry: data })), {
  default: () => ({ entry: null }),
});
const { data: projects } = await useAsyncData("time-projects", () =>
  request<{ items: { id: string; name: string }[] }>("/api/proxy/projects", { query: { pageSize: 100 } }), {
  default: () => ({ items: [] }),
});
const intervals = computed(() => [
  { label: "ไม่ระบุโปรเจกต์", value: "__none" },
  ...projects.value.items.map(item => ({ label: item.name, value: item.id })),
]);

const clock = async () => {
  busy.value = true;
  fault.value = "";
  const direction = active.value.entry ? "clock-out" : "clock-in";
  try {
    await request(`/api/proxy/time/${direction}`, { method: "POST", body: direction === "clock-in" ? {
      projectId: projectId.value === "__none" ? null : projectId.value, notes: notes.value.trim() || null,
    } : undefined });
    if (direction === "clock-out") notes.value = "";
    await refresh();
    revision.value++;
  } catch {
    fault.value = "บันทึกเวลาไม่สำเร็จ กรุณาตรวจสถานะแล้วลองใหม่";
    await refresh();
  } finally {
    busy.value = false;
  }
};
</script>
