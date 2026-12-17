<template>
  <button type="button" :aria-label="`ขยายภาพ: ${alt}`" class="block w-full cursor-zoom-in overflow-hidden rounded-xl ring ring-default focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-primary" @click="show({ src, alt, tall: height > width })">
    <img :src="src" :alt="alt" :width="width" :height="height" loading="lazy" class="h-auto w-full">
  </button>
</template>

<script setup lang="ts">
/** One picture from public/guide/img that opens at full size. The real size keeps the page from jumping while it loads. */
const props = defineProps<{ name: string; alt: string; width: number; height: number }>();
const { show } = useGuideViewer();
const src = computed(() => `/guide/img/${props.name}.webp`);
</script>
