<template>
  <UModal v-model:open="open" title="แจ้งเตือนทางอีเมล">
    <template #body>
      <p v-if="!ready" role="status" class="py-6 text-center text-sm text-muted">{{ fault || "กำลังโหลด…" }}</p>
      <form v-else class="space-y-5" @submit.prevent="save">
        <UAlert v-if="fault" color="error" :title="fault" />
        <UAlert v-if="!saved?.ready" color="warning" variant="subtle" icon="solar:info-circle-linear" title="ระบบยังไม่ได้เปิดส่งอีเมล" description="ตั้งค่าไว้ก่อนได้ จะเริ่มส่งเมื่อเจ้าของระบบเปิดใช้งาน" />
        <USwitch v-model="form.urgent" label="เรื่องด่วน" description="ของค้างคืน อุปกรณ์ไม่พอ ใบแจ้งหนี้เกินกำหนด และงานเลยกำหนด ส่งทันทีที่พบ เรื่องละครั้ง" class="items-start" />
        <USwitch v-model="form.digest" label="สรุปประจำวัน" description="ทุกเรื่องที่ยังค้างอยู่ รวมเป็นฉบับเดียวตอน 08:00 วันไหนไม่มีเรื่องก็ไม่ส่ง" class="items-start" />
        <UFormField label="ส่งไปที่" name="address" :help="`เว้นว่างเพื่อใช้ ${saved?.email}`"><UInput v-model="form.address" type="email" maxlength="254" placeholder="you@company.com" class="w-full" /></UFormField>
        <div class="flex justify-end gap-2"><UButton variant="soft" color="neutral" @click="open = false">ยกเลิก</UButton><UButton type="submit" :loading="saving">บันทึก</UButton></div>
      </form>
    </template>
  </UModal>
</template>

<script setup lang="ts">
interface Saved { urgent: boolean; digest: boolean; address: string; email: string; ready: boolean }
const open = useState("mail-preferences", () => false);
const toast = useToast();
const saved = ref<Saved>();
const ready = ref(false);
const saving = ref(false);
const fault = ref("");
const form = reactive({ urgent: false, digest: false, address: "" });
watch(open, async (isOpen) => {
  if (!isOpen) return;
  ready.value = false;
  fault.value = "";
  try {
    saved.value = await $fetch<Saved>("/api/proxy/me/mail");
    Object.assign(form, { urgent: saved.value.urgent, digest: saved.value.digest, address: saved.value.address });
    ready.value = true;
  } catch (cause) {
    fault.value = apiError(cause, "โหลดไม่สำเร็จ กรุณาลองใหม่");
  }
});
const save = async () => {
  saving.value = true;
  fault.value = "";
  try {
    await $fetch("/api/proxy/me/mail", { method: "PUT", body: { ...form, address: form.address.trim() } });
    toast.add({ title: "บันทึกการแจ้งเตือนทางอีเมลแล้ว", color: "success" });
    open.value = false;
  } catch (cause) {
    fault.value = apiError(cause);
  } finally {
    saving.value = false;
  }
};
</script>
