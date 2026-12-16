<template>
  <section class="space-y-4">
    <ErrorState v-if="error" message="โหลดกฎการเช่าไม่สำเร็จ" @retry="refresh()" />
    <form v-else class="panel" @submit.prevent="save">
      <div class="border-b border-default p-4 sm:px-6">
        <h2 class="font-semibold text-highlighted">ราคาเช่าหลายวัน</h2>
        <p class="text-sm text-muted">ราคาเช่า = ราคาต่อวัน × ตัวคูณ ใช้ตอนสร้างใบเสนอราคาจากโปรเจกต์ ทุก 24 ชั่วโมงที่เริ่มแล้วนับเป็น 1 วัน</p>
      </div>
      <div class="space-y-5 p-4 sm:px-6">
        <div class="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
          <UFormField v-for="(_, index) in rates" :key="index" :label="`${index + 1} วัน`" :name="`rate-${index}`"><NumberInput v-model="rates[index]" min="0.01" step="0.01" class="w-full" /></UFormField>
        </div>
        <div class="flex flex-wrap gap-2">
          <UButton variant="soft" color="neutral" icon="solar:add-linear" :disabled="rates.length >= 31" @click="rates.push(rates.at(-1) ?? '1')">เพิ่มวัน</UButton>
          <UButton variant="soft" color="neutral" icon="solar:minus-circle-linear" :disabled="rates.length <= 1" @click="rates.pop()">ลดวัน</UButton>
        </div>
        <div class="grid gap-4 sm:grid-cols-2">
          <UFormField :label="`หลังวันที่ ${rates.length} เพิ่มวันละ`" name="extraDayRate"><NumberInput v-model="extra" min="0" step="0.01" class="w-full" /></UFormField>
          <UFormField label="ทำงานเกินกี่ชั่วโมงต่อวันจึงนับล่วงเวลา" name="overtimeHours"><NumberInput v-model="overtime" min="1" max="24" step="1" class="w-full" /></UFormField>
        </div>
        <p class="rounded-xl bg-muted p-4 text-sm">ตัวอย่าง ของราคา 1,000 บาท/วัน: <template v-for="(days, index) in [1, 3, 7, 10]" :key="days">{{ index ? " · " : "" }}{{ days }} วัน <b class="tabular-nums">{{ formatMoney(1000 * rentalMultiplier(days, rules)) }}</b></template></p>
      </div>
      <div class="flex justify-end border-t border-default p-4 sm:px-6"><UButton type="submit" :loading="busy === 'save'" :disabled="!valid">บันทึกกฎการเช่า</UButton></div>
    </form>
  </section>
</template>

<script setup lang="ts">
import { rentalMultiplier } from "@rentflow/shared";

const { formatMoney } = useFormat();
const { busy, run } = useAction();
const { data, error, refresh } = await useFetch<{ dayRates: number[]; extraDayRate: string; overtimeHours: number }>("/api/proxy/company", { key: "settings-rules" });
const rates = ref<string[]>([]);
const extra = ref("");
const overtime = ref("");
watch(data, (saved) => {
  if (!saved) return;
  rates.value = saved.dayRates.map(String);
  extra.value = String(Number(saved.extraDayRate));
  overtime.value = String(saved.overtimeHours);
}, { immediate: true });
const rules = computed(() => ({ dayRates: rates.value.map(Number), extraDayRate: Number(extra.value), overtimeHours: Number(overtime.value) }));
const valid = computed(() => rules.value.dayRates.every((rate) => rate > 0) && extra.value !== "" && Number.isInteger(rules.value.overtimeHours) && rules.value.overtimeHours > 0);
const save = async () => {
  if (await run("save", () => $fetch("/api/proxy/company/rules", { method: "PUT", body: rules.value }), "บันทึกกฎการเช่าแล้ว")) await refresh();
};
</script>
