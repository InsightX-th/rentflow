<template>
  <NuxtLink :to="`/projects/${booking.id}`" class="flex gap-3 p-3">
    <span class="w-1.5 shrink-0 rounded-full" :class="bookingStatus[booking.status]?.tone" />
    <span class="min-w-0 flex-1">
      <span class="block font-semibold text-highlighted">{{ booking.name }}</span>
      <span class="block text-sm">{{ bookingPeriod(booking) }}</span>
      <span class="block text-xs text-muted">{{ booking.venue ?? booking.province ?? "ยังไม่ระบุสถานที่" }}</span>
    </span>
    <UIcon name="solar:alt-arrow-right-linear" class="mt-1 size-4 shrink-0 text-dimmed" />
  </NuxtLink>
</template>

<script setup lang="ts">
defineProps<{ booking: CalendarBooking }>();
</script>
