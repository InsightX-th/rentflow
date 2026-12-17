<template>
  <span class="inline-flex flex-wrap items-baseline justify-end gap-x-1.5 tabular-nums">
    <span :class="percent === null ? 'text-toned' : 'font-semibold text-default'">{{ formatMoney(percent === null ? dailyRate : promoRate) }}</span>
    <template v-if="percent !== null">
      <s class="text-xs text-muted">{{ formatMoney(dailyRate) }}</s>
      <span class="text-xs font-medium text-error">-{{ percent }}%</span>
    </template>
    <span v-if="rateType" class="text-xs text-muted">{{ rateType === "FLAT" ? "เหมาจ่าย" : "/วัน" }}</span>
  </span>
</template>

<script setup lang="ts">
import type { Money, RateType } from "~/types/api";

/** `rateType` adds the unit, "/วัน" or "เหมาจ่าย"; leave it out where the column already says it. */
const props = defineProps<{ dailyRate: Money; promoRate?: Money | null; rateType?: RateType }>();
const { formatMoney } = useFormat();
const percent = computed(() => promoPercent(props.dailyRate, props.promoRate));
</script>
