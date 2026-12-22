<template>
  <ClientOnly>
    <UButton :icon="dark ? 'solar:sun-2-linear' : 'solar:moon-linear'" variant="ghost" color="neutral" size="lg" :aria-label="dark ? 'เปลี่ยนเป็นโหมดสว่าง' : 'เปลี่ยนเป็นโหมดมืด'" @click="toggle" />
    <!-- The server cannot know the chosen theme, so it keeps the space without guessing the icon. -->
    <template #fallback><span class="size-10 shrink-0" aria-hidden="true" /></template>
  </ClientOnly>
</template>

<script setup lang="ts">
const colorMode = useColorMode();
const dark = computed(() => colorMode.value === "dark");
const toggle = () => { colorMode.preference = dark.value ? "light" : "dark"; };
</script>
