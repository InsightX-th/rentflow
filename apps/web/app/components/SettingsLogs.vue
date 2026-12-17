<template>
  <section class="space-y-4">
    <ErrorState v-if="error" message="โหลดการตั้งค่าประวัติไม่สำเร็จ" @retry="refresh()" />
    <form v-else class="panel" @submit.prevent="submit">
      <div class="border-b border-default p-4 sm:px-6">
        <h2 class="font-semibold text-highlighted">การเก็บประวัติ</h2>
        <p class="text-sm text-muted">ใช้กับประวัติกิจกรรมและประวัติการเข้าสู่ระบบทั้งหมด รวมถึงกิจกรรมในหน้าโปรเจกต์</p>
      </div>
      <div class="space-y-4 p-4 sm:px-6">
        <USwitch v-model="enabled" label="ลบประวัติเก่าอัตโนมัติ" :description="enabled ? 'รายการที่เก่ากว่ากำหนดจะถูกลบถาวร ระบบตรวจทุกชั่วโมง' : 'ปิดอยู่ ระบบเก็บประวัติไว้ทั้งหมด'" />
        <UFormField v-if="enabled" label="เก็บไว้กี่วัน" name="days" :help="`1–${MAX_DAYS.toLocaleString('th-TH')} วัน`">
          <NumberInput v-model="days" min="1" :max="MAX_DAYS" step="1" class="w-full sm:w-48" />
        </UFormField>
      </div>
      <div class="flex justify-end border-t border-default p-4 sm:px-6"><UButton type="submit" :loading="Boolean(busy)" :disabled="!valid || wanted === data?.days">บันทึก</UButton></div>
    </form>
    <ConfirmDialog
      :open="expired > 0" title="ลบประวัติเก่า" :loading="busy === 'save'"
      :message="`มีประวัติที่เก่ากว่า ${wanted} วันอยู่ ${expired.toLocaleString('th-TH')} รายการ จะถูกลบทันทีและกู้คืนไม่ได้`"
      @confirm="save" @cancel="expired = 0"
    />
  </section>
</template>

<script setup lang="ts">
const MAX_DAYS = 3650;

const { busy, run } = useAction();
const { data, error, refresh } = await useFetch<{ days: number | null }>("/api/proxy/company/logs", { key: "settings-logs" });
const enabled = ref(false);
const days = ref("90");
watch(data, (saved) => {
  if (!saved) return;
  enabled.value = saved.days !== null;
  if (saved.days !== null) days.value = String(saved.days);
}, { immediate: true });

const wanted = computed(() => enabled.value ? Number(days.value) : null);
const valid = computed(() => wanted.value === null || (Number.isInteger(wanted.value) && wanted.value >= 1 && wanted.value <= MAX_DAYS));

/** Rows that saving would delete right away; asked for first because they cannot come back. */
const expired = ref(0);
const submit = async () => {
  if (!valid.value) return;
  if (wanted.value !== null) {
    let count = 0;
    const counted = await run("count", async () => {
      ({ count } = await $fetch<{ count: number }>("/api/proxy/company/logs/expired", { query: { days: wanted.value } }));
    });
    if (!counted) return;
    if (count) { expired.value = count; return; }
  }
  await save();
};
const save = async () => {
  if (await run("save", () => $fetch("/api/proxy/company/logs", { method: "PUT", body: { days: wanted.value } }), "บันทึกการเก็บประวัติแล้ว")) await refresh();
  expired.value = 0;
};
</script>
