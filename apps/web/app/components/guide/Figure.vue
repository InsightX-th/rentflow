<template>
  <UCard as="figure" variant="soft" :ui="{ root: 'rounded-2xl', body: ['grid gap-4 p-3 sm:p-4', side && 'md:grid-cols-[minmax(0,11fr)_minmax(0,9fr)] md:items-center md:gap-6'] }">
    <GuideShot :name="name" :alt="alt" :width="width" :height="height" />
    <figcaption class="grid gap-3 text-toned"><slot /></figcaption>
  </UCard>
</template>

<script setup lang="ts">
/** A screenshot with its explanation: below it, or beside it with `side` for narrow pictures. */
const { width = 1600, height = 1000 } = defineProps<{ name: string; alt: string; width?: number; height?: number; side?: boolean }>();
</script>
