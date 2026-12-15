<template>
  <section class="rounded-2xl border border-default bg-elevated p-5">
    <div class="mb-4 flex items-center justify-between gap-2">
      <div>
        <h3 class="text-sm font-semibold text-default">{{ t("dashboard.revenueTrend") }}</h3>
        <p class="text-xs text-muted">{{ t("common.thb") }}</p>
      </div>
      <UButton
        variant="ghost"
        color="neutral"
        size="sm"
        icon="solar:refresh-linear"
        :aria-label="t('common.retry')"
        @click="() => refresh()"
      />
    </div>

    <div v-if="pending" class="flex h-36 items-end gap-3">
      <USkeleton v-for="n in 6" :key="n" class="flex-1 rounded-t-md" style="height: 70%" />
    </div>

    <ErrorState v-else-if="error" :message="String(error)" @retry="refresh" />

    <div v-else-if="!months?.length">
      <EmptyState :title="t('dashboard.noRevenueYet')" />
    </div>

    <div v-else class="flex gap-3">
      <div
        v-for="m in months"
        :key="m.month"
        class="group flex flex-1 flex-col items-center gap-2"
      >
        <div class="flex h-36 w-full items-end">
          <div
            class="w-full rounded-t-md bg-primary/80 transition-colors group-hover:bg-primary"
            :style="{ height: `${Math.max((m.value / max) * 100, 2)}%` }"
            :title="`${m.month}: ${formatMoney(m.value)}`"
          />
        </div>
        <span class="text-xs text-muted">{{ m.month }}</span>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import type { RevenueMonth } from "~/types/api";

const { t } = useI18n();
const { formatMoney } = useFormat();

const { data: months, pending, error, refresh } =
  await useFetch<RevenueMonth[]>("/api/proxy/dashboard/revenue-trend");

const max = computed(() =>
  Math.max(...(months.value ?? []).map((m) => m.value), 1),
);
</script>
