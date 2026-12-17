<template>
  <UCard :ui="{ root: 'rounded-2xl', body: 'grid gap-4' }">
    <div class="flex items-center gap-4">
      <UProgress :model-value="finished" :max="done.length" aria-label="ความคืบหน้าการตั้งค่า" />
      <span class="shrink-0 text-sm font-medium text-toned">{{ finished }} / {{ done.length }}</span>
    </div>
    <UCheckbox v-for="(label, index) in GUIDE_SETUP_STEPS" :key="label" v-model="done[index]" :label="label" size="xl" @update:model-value="remember(index)" />
  </UCard>
</template>

<script setup lang="ts">
import { GUIDE_SETUP_STEPS } from "~/config/guide";

/** Setup steps the reader ticks off. Kept in this browser only. */
const done = ref(GUIDE_SETUP_STEPS.map(() => false));
const finished = computed(() => done.value.filter(Boolean).length);
const storageKey = (index: number) => `rentflow-guide-c${index + 1}`;
const remember = (index: number) => {
  // Private windows may refuse storage; the list still works for this visit.
  try { localStorage.setItem(storageKey(index), done.value[index] ? "1" : "0"); } catch { /* not remembered */ }
};
onMounted(() => {
  try { done.value = done.value.map((_, index) => localStorage.getItem(storageKey(index)) === "1"); } catch { /* start unchecked */ }
});
</script>
