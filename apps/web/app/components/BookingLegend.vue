<template>
  <p class="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
    <span v-for="group in active ? bookingGroups.slice(0, 3) : bookingGroups" :key="group.label" class="flex items-center gap-1.5"><i class="size-3 rounded" :class="group.tone" />{{ group.label }}</span>
  </p>
</template>

<script setup lang="ts">
/** `active` leaves out finished and cancelled jobs. */
defineProps<{ active?: boolean }>();
</script>
