<template>
  <div class="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between print:hidden">
    <div class="min-w-0">
      <h1 class="text-2xl font-bold leading-snug text-highlighted">{{ title }}</h1>
      <p v-if="subtitle" class="mt-0.5 text-sm text-muted">{{ subtitle }}</p>
    </div>
    <div v-if="$slots.actions" class="flex shrink-0 flex-wrap items-center gap-2">
      <slot name="actions" />
    </div>
  </div>
</template>

<script setup lang="ts">
defineProps<{ title: string; subtitle?: string }>();
</script>
