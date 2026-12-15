<template>
  <div
    class="rounded-2xl border border-default bg-elevated p-4 transition-colors"
    :class="to ? 'hover:border-primary/40' : ''"
  >
    <NuxtLink v-if="to" :to="to" class="block outline-none">
      <div class="flex items-center justify-between gap-2">
        <p class="text-xs font-medium text-muted">{{ label }}</p>
        <UIcon v-if="icon" :name="icon" class="h-4 w-4 shrink-0" :class="color" />
      </div>
      <p class="mt-2 text-2xl font-bold tracking-tight text-default tabular-nums">{{ value }}</p>
      <p v-if="sub" class="mt-1 text-xs text-muted">{{ sub }}</p>
    </NuxtLink>
    <div v-else>
      <div class="flex items-center justify-between gap-2">
        <p class="text-xs font-medium text-muted">{{ label }}</p>
        <UIcon v-if="icon" :name="icon" class="h-4 w-4 shrink-0" :class="color" />
      </div>
      <p class="mt-2 text-2xl font-bold tracking-tight text-default tabular-nums">{{ value }}</p>
      <p v-if="sub" class="mt-1 text-xs text-muted">{{ sub }}</p>
    </div>
  </div>
</template>

<script setup lang="ts">
defineProps<{
  label: string;
  value: string;
  sub?: string;
  icon?: string;
  color?: string;
  to?: string;
}>();
</script>
