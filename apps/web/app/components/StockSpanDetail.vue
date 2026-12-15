<template>
  <div class="w-72 p-3">
    <p class="font-semibold text-highlighted">{{ title }}</p>
    <p class="text-sm text-muted">{{ state }}</p>
    <ul class="mt-2 space-y-1.5 border-t border-default pt-2 text-sm">
      <li v-for="(booking, index) in bookings" :key="index" class="flex justify-between gap-3">
        <span class="min-w-0">{{ booking.project?.name ?? "ไม่ระบุโปรเจกต์" }}<span class="block text-xs text-muted">{{ bookingPeriod(booking) }}{{ booking.status === "OUT" ? " · ออกงานอยู่" : "" }}</span></span>
        <b class="shrink-0 tabular-nums">{{ booking.qty }} ชิ้น</b>
      </li>
    </ul>
  </div>
</template>

<script setup lang="ts">
defineProps<{ title: string; state: string; bookings: StockBooking[] }>();
</script>
