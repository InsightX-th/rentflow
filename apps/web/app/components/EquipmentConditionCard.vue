<template>
  <section class="overflow-hidden rounded-xl border border-default bg-default">
    <header class="flex items-center gap-2 border-b border-default bg-muted px-5 py-3">
      <UButton
        variant="link"
        color="neutral"
        class="min-w-0 flex-1 justify-start px-0 font-semibold"
        :aria-expanded="expanded"
        @click="expanded = !expanded"
      >
        {{ card.conditionPercent === "" ? "สภาพใหม่ (ยังไม่ระบุ %)" : `สภาพ ${card.conditionPercent}%` }}
        <span v-if="problems.length" class="ml-2 text-xs font-normal text-error">ยังกรอกไม่ครบ</span>
      </UButton>
      <UButton v-if="removable" size="sm" variant="outline" color="error" icon="solar:trash-bin-trash-linear" @click="emit('remove')">ลบสภาพนี้</UButton>
      <UButton
        variant="ghost"
        color="neutral"
        icon="solar:alt-arrow-down-linear"
        :aria-label="expanded ? 'ย่อ' : 'ขยาย'"
        :class="expanded ? 'rotate-180' : ''"
        @click="expanded = !expanded"
      />
    </header>

    <div v-show="expanded" class="space-y-6 p-5 sm:p-6">
      <div class="grid gap-5 sm:grid-cols-2">
        <UFormField label="สภาพสินค้า (%)" required help="เช่น 100 สำหรับของใหม่">
          <NumberInput v-model="card.conditionPercent" min="0" max="100" step="1" class="w-full" />
        </UFormField>
        <UFormField label="รหัส SKU" required>
          <UInput v-model="card.sku" class="w-full" placeholder="รหัสของสภาพนี้" />
        </UFormField>
      </div>

      <div class="space-y-1">
        <p class="text-sm font-medium text-default">รูปปกสินค้า <span class="text-error">*</span></p>
        <img v-if="!card.cover.length && card.imageUrl" :src="card.imageUrl" alt="รูปที่นำเข้ามา" class="size-28 rounded-lg border border-default object-cover">
        <PhotoBox v-model="card.cover" v-model:dropped="card.dropped" title="รูปปกสินค้า" single />
      </div>

      <div class="space-y-1">
        <p class="text-sm font-medium text-default">รูปแกลเลอรีสินค้า</p>
        <PhotoBox v-model="card.gallery" v-model:dropped="card.dropped" title="รูปแกลเลอรีสินค้า" />
      </div>

      <UFormField label="รูปแบบค่าเช่า" required>
        <URadioGroup v-model="card.rateType" orientation="horizontal" :items="rateTypes" />
      </UFormField>

      <div class="grid gap-5 sm:grid-cols-3">
        <UFormField :label="card.rateType === 'FLAT' ? 'ราคาเหมาจ่าย' : 'ค่าเช่าปกติ/วัน'" required :hint="t('common.thb')" :help="card.rateType === 'FLAT' ? 'จ่ายครั้งเดียวต่องาน ไม่คูณจำนวนวัน' : undefined">
          <NumberInput v-model="card.dailyRate" min="0" class="w-full" />
        </UFormField>
        <UFormField :label="card.rateType === 'FLAT' ? 'ราคาเหมาจ่ายโปรโมชัน' : 'ค่าเช่าโปรโมชัน/วัน'" :hint="t('common.thb')" :help="promoHelp" :error="promoError">
          <NumberInput v-model="card.promoRate" min="0" class="w-full" />
        </UFormField>
        <UFormField label="จำนวนทั้งหมด" required>
          <NumberInput v-model="card.totalQty" min="0" step="1" class="w-full" />
        </UFormField>
      </div>

      <UAlert v-if="showProblems && problems.length" color="error" variant="subtle" icon="solar:danger-triangle-linear" :title="problems.join(' · ')" />
    </div>
  </section>
</template>

<script setup lang="ts">
import type { ConditionForm } from "~/utils/equipment-media";

defineProps<{ removable: boolean; showProblems: boolean }>();
const emit = defineEmits<{ remove: [] }>();
const card = defineModel<ConditionForm>({ required: true });
const { t } = useI18n();

const expanded = ref(true);
const problems = computed(() => conditionProblems(card.value));
const promoError = computed(() =>
  card.value.promoRate !== "" && card.value.dailyRate !== "" && Number(card.value.promoRate) >= Number(card.value.dailyRate)
    ? "ราคาโปรโมชันต้องน้อยกว่าราคาปกติ" : undefined);
const rateTypes = [
  { label: "คิดต่อวัน", value: "DAILY" },
  { label: "เหมาจ่ายครั้งเดียว", value: "FLAT" },
];
const promoHelp = computed(() => {
  const percent = promoPercent(card.value.dailyRate || 0, card.value.promoRate === "" ? null : card.value.promoRate);
  return percent === null ? "เว้นว่างถ้าไม่มีโปรโมชัน" : `ลด ${percent}% จากราคาปกติ`;
});
</script>
