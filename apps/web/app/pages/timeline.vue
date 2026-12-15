<template>
  <div class="space-y-6">
    <PageHeader :title="t('timeline.title')" :subtitle="t('timeline.subtitle')">
      <template #actions>
        <UButton
          variant="ghost"
          color="neutral"
          icon="solar:refresh-linear"
          :aria-label="t('common.retry')"
          @click="refresh"
        />
      </template>
    </PageHeader>

    <ErrorState v-if="error" :message="String(error)" @retry="refresh" />

    <div v-else-if="pending" class="space-y-3">
      <USkeleton class="h-10 w-full rounded-xl" />
      <USkeleton class="h-96 w-full rounded-2xl" />
    </div>

    <template v-else>
      <!-- Toolbar + legend -->
      <div class="flex flex-wrap items-center gap-2">
        <UInput
          v-model="search"
          icon="solar:magnifier-linear"
          :placeholder="t('timeline.searchPlaceholder')"
          class="w-full sm:w-64"
        />
        <USelect
          v-model="categoryFilter"
          :items="categoryOptions"
          class="w-full sm:w-48"
        />
        <UButton
          v-if="hasActiveFilters"
          variant="ghost"
          color="neutral"
          icon="solar:refresh-linear"
          :aria-label="t('common.clearFilters')"
          @click="clearFilters"
        />
        <span class="ml-auto text-xs tabular-nums text-muted">
          {{ t("timeline.today") }}: {{ formatNumber(totalBookedToday) }}
          {{ t("planning.units") }}
        </span>
      </div>

      <div class="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
        <span class="flex items-center gap-1.5">
          <span class="h-3 w-3 rounded-sm bg-success/20" />
          {{ t("timeline.legendAvailable") }}
        </span>
        <span class="flex items-center gap-1.5">
          <span class="h-3 w-3 rounded-sm bg-warning/30" />
          {{ t("timeline.legendPartial") }}
        </span>
        <span class="flex items-center gap-1.5">
          <span class="h-3 w-3 rounded-sm bg-error/30" />
          {{ t("timeline.legendFull") }}
        </span>
        <span class="flex items-center gap-1.5">
          <span class="h-3 w-3 rounded-sm bg-muted/60" />
          {{ t("timeline.legendMaintenance") }}
        </span>
      </div>

      <EmptyState
        v-if="rows.length === 0"
        :title="hasActiveFilters ? t('common.noFilterResults') : t('timeline.noEquipment')"
        :description="hasActiveFilters ? undefined : t('common.emptyHint')"
      >
        <UButton
          v-if="hasActiveFilters"
          variant="outline"
          color="neutral"
          size="sm"
          icon="solar:refresh-linear"
          @click="clearFilters"
        >
          {{ t("common.clearFilters") }}
        </UButton>
      </EmptyState>

      <!-- Grid -->
      <div v-else class="overflow-hidden rounded-2xl border border-default bg-elevated">
        <div class="overflow-x-auto">
          <table class="w-full border-separate border-spacing-0 text-sm">
            <thead>
              <tr class="text-[10px] uppercase tracking-wider text-muted">
                <th
                  class="sticky left-0 z-10 min-w-44 border-b border-default bg-elevated px-3 py-2 text-left font-medium"
                >
                  {{ t("timeline.title") }}
                </th>
                <th
                  v-for="day in days"
                  :key="day.key"
                  class="border-b border-default px-0 py-2 text-center font-medium"
                  :class="day.isToday ? 'bg-primary/10 text-primary' : 'bg-elevated'"
                  :title="day.key"
                >
                  <span class="block">{{ weekdayNarrow(day.date) }}</span>
                  <span class="block tabular-nums">{{ dayNumber(day.date) }}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="item in rows"
                :key="item.id"
                class="text-sm"
              >
                <td
                  class="sticky left-0 z-10 border-b border-default bg-elevated px-3 py-2"
                >
                  <NuxtLink
                    :to="`/catalog/${item.id}`"
                    class="block max-w-44 truncate font-medium text-default underline-offset-2 hover:text-primary hover:underline"
                  >
                    {{ item.name }}
                  </NuxtLink>
                  <p class="max-w-44 truncate font-mono text-[10px] text-muted">
                    {{ item.sku }} · {{ item.totalQty }}
                  </p>
                </td>
                <td
                  v-for="day in days"
                  :key="day.key"
                  class="border-b border-default p-0.5 text-center"
                  :class="day.isToday ? 'bg-primary/5' : ''"
                >
                  <span
                    v-if="cell(item, day.key).booked > 0"
                    class="mx-auto flex h-7 w-full min-w-6 items-center justify-center rounded-md text-[11px] font-semibold tabular-nums"
                    :class="cellClasses[cell(item, day.key).state]"
                    :title="t('timeline.bookedOf', {
                      booked: cell(item, day.key).booked,
                      total: item.totalQty,
                    })"
                  >
                    {{ cell(item, day.key).booked }}
                  </span>
                  <span
                    v-else-if="cell(item, day.key).state === 'maintenance'"
                    class="mx-auto block h-7 w-full min-w-6 rounded-md bg-muted/60"
                    :title="t('timeline.legendMaintenance')"
                  />
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import type { Equipment, Paginated, Rental } from "~/types/api";

const { t, locale } = useI18n();
const { formatNumber } = useFormat();

const PAGE_SIZE = 100;
const HORIZON_DAYS = 30;

// ── Data ────────────────────────────────────────────────────────
const {
  data: equipmentData,
  pending: equipmentPending,
  error: equipmentError,
  refresh: refreshEquipment,
} = await useFetch<Paginated<Equipment>>("/api/proxy/equipment", {
  query: { pageSize: PAGE_SIZE },
});

const {
  data: reservedData,
  pending: reservedPending,
  error: reservedError,
  refresh: refreshReserved,
} = await useFetch<Paginated<Rental>>("/api/proxy/rentals", {
  query: { status: "RESERVED", pageSize: PAGE_SIZE },
});

const {
  data: outData,
  pending: outPending,
  error: outError,
  refresh: refreshOut,
} = await useFetch<Paginated<Rental>>("/api/proxy/rentals", {
  query: { status: "OUT", pageSize: PAGE_SIZE },
});

const pending = computed(
  () => equipmentPending.value || reservedPending.value || outPending.value,
);
const error = computed(
  () => equipmentError.value ?? reservedError.value ?? outError.value,
);

const refresh = () => {
  refreshEquipment();
  refreshReserved();
  refreshOut();
};

// ── Grid days (local time, next 30 days) ────────────────────────
const dayKey = (date: Date): string => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
};

interface GridDay {
  key: string;
  date: Date;
  isToday: boolean;
}

const days = computed<GridDay[]>(() => {
  const result: GridDay[] = [];
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  for (let i = 0; i < HORIZON_DAYS; i += 1) {
    const date = new Date(today);
    date.setDate(date.getDate() + i);
    result.push({ key: dayKey(date), date, isToday: i === 0 });
  }
  return result;
});

const dayNumber = (date: Date) =>
  new Intl.DateTimeFormat(locale.value, { day: "numeric" }).format(date);
const weekdayNarrow = (date: Date) =>
  new Intl.DateTimeFormat(locale.value, { weekday: "narrow" }).format(date);

// ── Booked quantity per equipment per day ───────────────────────
const activeBookings = computed<Rental[]>(() => [
  ...(reservedData.value?.items ?? []),
  ...(outData.value?.items ?? []),
]);

/** equipmentId → (dayKey → booked qty). Reservation dates are UTC-midnight
 *  ISO strings, so the YYYY-MM-DD prefix is the intended calendar date. */
const bookedMap = computed(() => {
  const map = new Map<string, Map<string, number>>();
  for (const booking of activeBookings.value) {
    const start = booking.startDate.slice(0, 10);
    const end = booking.endDate.slice(0, 10);
    let perDay = map.get(booking.equipmentId);
    if (!perDay) {
      perDay = new Map();
      map.set(booking.equipmentId, perDay);
    }
    for (const day of days.value) {
      if (day.key >= start && day.key <= end) {
        perDay.set(day.key, (perDay.get(day.key) ?? 0) + booking.qty);
      }
    }
  }
  return map;
});

// ── Filters ─────────────────────────────────────────────────────
const search = ref("");
const categoryFilter = ref("ALL");

const categoryOptions = computed(() => {
  const categories = new Set<string>();
  for (const item of equipmentData.value?.items ?? []) {
    if (item.category) categories.add(item.category);
  }
  return [
    { label: t("common.all"), value: "ALL" },
    ...[...categories].sort().map((c) => ({ label: c, value: c })),
  ];
});

const rows = computed(() => {
  const q = search.value.trim().toLowerCase();
  return (equipmentData.value?.items ?? []).filter((item) => {
    if (categoryFilter.value !== "ALL" && item.category !== categoryFilter.value) {
      return false;
    }
    if (!q) return true;
    return (
      item.name.toLowerCase().includes(q) ||
      item.sku.toLowerCase().includes(q) ||
      item.brand.toLowerCase().includes(q)
    );
  });
});

const hasActiveFilters = computed(
  () => search.value.trim() !== "" || categoryFilter.value !== "ALL",
);

const clearFilters = () => {
  search.value = "";
  categoryFilter.value = "ALL";
};

// ── Cell state ──────────────────────────────────────────────────
type CellState = "maintenance" | "available" | "partial" | "full";

const cell = (equipment: Equipment, key: string): { booked: number; state: CellState } => {
  if (equipment.status === "MAINTENANCE" || equipment.status === "RETIRED") {
    return { booked: 0, state: "maintenance" };
  }
  const booked = bookedMap.value.get(equipment.id)?.get(key) ?? 0;
  if (booked === 0) return { booked, state: "available" };
  if (booked >= equipment.totalQty) return { booked, state: "full" };
  return { booked, state: "partial" };
};

const cellClasses: Record<CellState, string> = {
  maintenance: "bg-muted/60 text-muted",
  available: "bg-success/10 text-success",
  partial: "bg-warning/15 text-warning",
  full: "bg-error/15 text-error",
};

const totalBookedToday = computed(() => {
  const key = days.value[0]?.key;
  if (!key) return 0;
  let sum = 0;
  for (const item of equipmentData.value?.items ?? []) {
    sum += bookedMap.value.get(item.id)?.get(key) ?? 0;
  }
  return sum;
});
</script>
