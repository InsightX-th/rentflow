<template>
  <div class="grid grid-cols-2 gap-2.5 sm:gap-3" :class="cards.length === 3 ? 'lg:grid-cols-3' : 'lg:grid-cols-4'">
    <component
      :is="card.to ? NuxtLink : 'div'"
      v-for="card in cards"
      :key="card.label"
      :to="card.to"
      class="relative min-h-24 min-w-0 rounded-2xl p-3.5 sm:p-4"
      :class="[tones[card.tone], card.to && 'transition-transform hover:-translate-y-0.5']"
    >
      <p class="pr-9 text-xs leading-snug opacity-90">{{ card.label }}</p>
      <p class="mt-1 truncate text-xl font-bold tabular-nums sm:text-2xl">{{ card.value }}</p>
      <p v-if="card.sub" class="truncate text-xs opacity-85">{{ card.sub }}</p>
      <span class="absolute right-3 top-3 grid size-8 place-items-center rounded-lg bg-current/15" aria-hidden="true">
        <UIcon :name="card.icon" class="size-4.5" />
      </span>
    </component>
  </div>
</template>

<script setup lang="ts">
import { NuxtLink } from "#components";
import type { KpiCard, KpiTone } from "~/config/kpis";

defineProps<{ cards: KpiCard[] }>();

/** Written out in full so Tailwind finds the class names. */
const tones: Record<KpiTone, string> = {
  primary: "kpi-primary", success: "kpi-success", warning: "kpi-warning", error: "kpi-error", secondary: "kpi-secondary",
};
</script>
