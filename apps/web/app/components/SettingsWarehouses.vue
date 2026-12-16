<template>
  <section class="space-y-4">
    <ErrorState v-if="error" message="โหลดรายการคลังไม่สำเร็จ" @retry="refresh()" />
    <DataTable v-else :columns="columns" :rows="warehouses" empty-title="ยังไม่มีคลัง">
      <template #toolbar><UButton icon="solar:add-circle-linear" @click="show()">เพิ่มคลัง</UButton></template>
      <template #cell-name="{ row }"><span class="font-medium">{{ row.name }}</span></template>
      <template #cell-isActive="{ row }"><UBadge :color="row.isActive ? 'success' : 'neutral'" variant="subtle" class="rounded-full">{{ row.isActive ? "เปิดใช้งาน" : "ปิดใช้งาน" }}</UBadge></template>
      <template #actions="{ row }"><UButton variant="ghost" color="neutral" icon="solar:pen-linear" :aria-label="`แก้ไข ${row.name}`" @click="show(row)" /></template>
    </DataTable>

    <UModal v-model:open="open" :title="editing ? 'แก้ไขคลัง' : 'เพิ่มคลัง'">
      <template #body>
        <form class="space-y-4" @submit.prevent="save">
          <UAlert v-if="fault" color="error" :title="fault" />
          <div class="grid gap-4 sm:grid-cols-2">
            <UFormField label="ชื่อคลัง" name="name"><UInput v-model="form.name" maxlength="120" class="w-full" /></UFormField>
            <UFormField label="รหัสคลัง" name="code" help="อังกฤษ ตัวเลข และขีด ใช้ในรหัส QR"><UInput v-model="form.code" maxlength="20" class="w-full" /></UFormField>
          </div>
          <UFormField label="ที่อยู่" name="location"><UTextarea v-model="form.location" :rows="2" maxlength="500" class="w-full" /></UFormField>
          <div class="grid gap-4 sm:grid-cols-3">
            <UFormField label="จังหวัด" name="province"><UInput v-model="form.province" maxlength="100" class="w-full" /></UFormField>
            <UFormField label="ผู้ดูแล" name="manager"><UInput v-model="form.manager" maxlength="120" class="w-full" /></UFormField>
            <UFormField label="โทรศัพท์" name="phone"><UInput v-model="form.phone" maxlength="50" class="w-full" /></UFormField>
          </div>
          <USwitch v-model="form.isActive" label="เปิดใช้งาน" description="คลังที่ปิดจะเลือกตอนเบิกหรือรับของไม่ได้" />
          <div class="flex justify-end gap-2"><UButton variant="soft" color="neutral" @click="open = false">ยกเลิก</UButton><UButton type="submit" :loading="saving">บันทึก</UButton></div>
        </form>
      </template>
    </UModal>
  </section>
</template>

<script setup lang="ts">
import type { DataColumn } from "~/types/table";
import type { Warehouse } from "~/types/api";

const toast = useToast();
const { data: warehouses, error, refresh } = await useFetch<Warehouse[]>("/api/proxy/inventory/warehouses", { default: () => [], key: "settings-warehouses" });
const columns: DataColumn<Warehouse>[] = [
  { key: "name", label: "คลัง", value: (row) => row.name }, { key: "code", label: "รหัส", value: (row) => row.code },
  { key: "location", label: "ที่อยู่", value: (row) => [row.location, row.province].filter(Boolean).join(" ") }, { key: "manager", label: "ผู้ดูแล", value: (row) => [row.manager, row.phone].filter(Boolean).join(" · ") },
  { key: "units", label: "เครื่อง", align: "right", value: (row) => row._count?.units ?? 0 }, { key: "isActive", label: "สถานะ", value: (row) => row.isActive ? 1 : 0 },
];
const open = ref(false);
const saving = ref(false);
const fault = ref("");
const editing = ref<Warehouse>();
const form = reactive({ name: "", code: "", location: "", province: "", manager: "", phone: "", isActive: true });
const show = (row?: Warehouse) => {
  editing.value = row;
  fault.value = "";
  Object.assign(form, { name: row?.name ?? "", code: row?.code ?? "", location: row?.location ?? "", province: row?.province ?? "", manager: row?.manager ?? "", phone: row?.phone ?? "", isActive: row?.isActive ?? true });
  open.value = true;
};
const save = async () => {
  if (!form.name.trim() || !form.code.trim()) {
    fault.value = "กรุณากรอกชื่อและรหัสคลัง";
    return;
  }
  saving.value = true;
  fault.value = "";
  try {
    const id = editing.value?.id;
    await $fetch(`/api/proxy/inventory/warehouses${id ? `/${id}` : ""}`, { method: id ? "PATCH" : "POST", body: { ...form, name: form.name.trim(), code: form.code.trim() } });
    open.value = false;
    toast.add({ title: "บันทึกคลังแล้ว", color: "success" });
    await refresh();
  } catch (cause) {
    fault.value = apiError(cause);
  } finally {
    saving.value = false;
  }
};
</script>
