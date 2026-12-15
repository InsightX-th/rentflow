<template>
  <p class="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
    <span v-for="key in statuses ?? Object.keys(bookingStatus)" :key="key" class="flex items-center gap-1.5"><i class="size-3 rounded" :class="bookingStatus[key]?.tone" />{{ bookingStatus[key]?.label }}</span>
  </p>
</template>

<script setup lang="ts">
defineProps<{ statuses?: string[] }>();
</script>
