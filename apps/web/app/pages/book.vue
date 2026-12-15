<template>
  <UCard class="w-full max-w-xl">
    <template #header>
      <h1 class="text-xl font-semibold">ส่งคำขอเช่าอุปกรณ์</h1>
      <p class="mt-1 text-sm text-muted">ระบุอุปกรณ์และช่วงวันใช้งาน ทีมงานจะติดต่อกลับเพื่อยืนยันจำนวนและราคา</p>
    </template>
    <UAlert v-if="received" color="success" title="ได้รับคำขอแล้ว" description="ทีมงานจะติดต่อคุณตามข้อมูลที่ระบุครับ" />
    <form v-else class="space-y-4" @submit.prevent="submit">
      <UAlert v-if="fault" color="error" :title="fault" />
      <UFormField label="ชื่อผู้ติดต่อ" required><UInput v-model="form.name" required maxlength="160" class="w-full" /></UFormField>
      <div class="grid gap-3 sm:grid-cols-2">
        <UFormField label="อีเมล" required><UInput v-model="form.email" required type="email" maxlength="254" class="w-full" /></UFormField>
        <UFormField label="โทรศัพท์"><UInput v-model="form.phone" type="tel" maxlength="50" class="w-full" /></UFormField>
        <UFormField label="เริ่มใช้งาน" required><UInput v-model="form.startDate" required type="datetime-local" class="w-full" /></UFormField>
        <UFormField label="สิ้นสุด" required><UInput v-model="form.endDate" required type="datetime-local" class="w-full" /></UFormField>
      </div>
      <UFormField label="อุปกรณ์ จำนวน และรายละเอียดงาน" required>
        <UTextarea v-model="form.description" required maxlength="2500" class="w-full" />
      </UFormField>
      <UButton type="submit" :loading="busy">ส่งคำขอ</UButton>
    </form>
  </UCard>
</template>

<script setup lang="ts">
definePageMeta({ layout: "auth" });
useHead({ title: "ส่งคำขอเช่าอุปกรณ์" });
const form = reactive({ name: "", email: "", phone: "", description: "", startDate: "", endDate: "" });
const busy = ref(false);
const received = ref(false);
const fault = ref("");

const submit = async () => {
  if (busy.value) return;
  busy.value = true;
  fault.value = "";
  try {
    const start = new Date(form.startDate);
    const end = new Date(form.endDate);
    if (!(start < end)) {
      fault.value = "วันสิ้นสุดต้องอยู่หลังวันเริ่ม";
      return;
    }
    const response = await $fetch<{ received: boolean }>("/api/proxy/booking-requests/submit", {
      method: "POST",
      body: { ...form, phone: form.phone.trim() || null, startDate: start.toISOString(), endDate: end.toISOString() },
    });
    received.value = response.received;
  } catch (cause) {
    const error = cause as { data?: { message?: unknown } };
    fault.value = typeof error.data?.message === "string" ? error.data.message : "ส่งคำขอไม่สำเร็จ กรุณาตรวจข้อมูลแล้วลองใหม่";
  } finally {
    busy.value = false;
  }
};
</script>
