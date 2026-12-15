<template>
  <div>
    <p v-if="!bookings.length" class="panel p-8 text-center text-sm text-muted">ไม่มีการจองใน 14 วันนี้</p>
    <template v-else>
      <WallCalendar :weeks="weeks" :bookings="bookings" class="hidden md:block" />
      <!-- Phones: a list reads better than seven narrow columns. -->
      <ul class="panel divide-y divide-default md:hidden"><li v-for="booking in bookings" :key="booking.id"><BookingLine :booking="booking" /></li></ul>
      <BookingLegend :statuses="['CONFIRMED', 'DRAFT', 'IN_PROGRESS']" />
    </template>
  </div>
</template>

<script setup lang="ts">
defineProps<{ bookings: CalendarBooking[] }>();
const today = dayKey(new Date());
const weeks = weeksBetween(today, addDays(today, 13));
</script>
