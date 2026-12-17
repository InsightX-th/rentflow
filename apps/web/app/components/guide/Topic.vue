<template>
  <div class="mt-4 grid gap-4">
    <h3 class="text-xl/snug font-semibold text-highlighted">{{ title }}</h3>
    <slot />
  </div>
</template>

<script setup lang="ts">
defineProps<{ title: string }>();
</script>
