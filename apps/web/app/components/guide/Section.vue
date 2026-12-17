<template>
  <section :id="id" class="grid scroll-mt-16 gap-4 py-10 lg:scroll-mt-0">
    <h2 class="text-2xl/snug font-bold text-highlighted sm:text-[2rem]/snug">{{ title }}</h2>
    <slot />
  </section>
</template>

<script setup lang="ts">
/** One chapter. `id` must be in GUIDE_SECTIONS so the contents list can reach it. */
defineProps<{ id: string; title: string }>();
</script>
