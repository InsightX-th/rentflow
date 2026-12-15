<template>
  <div class="space-y-6">
    <PageHeader :title="t('planning.title')" :subtitle="t('planning.subtitle')">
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

    <div v-else-if="pending" class="space-y-6">
      <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <USkeleton v-for="n in 4" :key="n" class="h-28 rounded-2xl" />
      </div>
      <USkeleton class="h-40 rounded-2xl" />
      <USkeleton class="h-64 rounded-2xl" />
    </div>

    <template v-else>
      <!-- Stats -->
      <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          :label="t('planning.activeBookings')"
          :value="formatNumber(activeCount)"
          icon="solar:calendar-check-linear"
          color="text-primary"
          to="/rentals"
        />
        <StatCard
          :label="t('planning.unitsOut')"
          :value="formatNumber(unitsOut)"
          :sub="t('planning.units')"
          icon="solar:box-linear"
          color="text-info"
          to="/inventory"
        />
        <StatCard
          :label="t('planning.shortageCount')"
          :value="formatNumber(shortageCount)"
          icon="solar:danger-triangle-linear"
          :color="shortageCount > 0 ? 'text-error' : 'text-success'"
        />
        <StatCard
          :label="t('planning.upcomingProjects')"
          :value="formatNumber(upcomingCount)"
          icon="solar:calendar-linear"
          color="text-accent"
          to="/projects"
        />
      </div>

      <!-- Shortage alerts -->
      <section class="rounded-2xl border border-default bg-elevated p-5">
        <div class="mb-3 flex items-center justify-between gap-2">
          <h2 class="text-sm font-semibold text-default">
            {{ t("planning.shortageCount") }}
          </h2>
          <UBadge
            v-if="shortageCount > 0"
            color="error"
            variant="subtle"
            size="xs"
            class="tabular-nums"
          >
            {{ shortageCount }}
          </UBadge>
        </div>

        <div
          v-if="shortages.length === 0"
          class="flex flex-col items-center gap-1 py-6 text-center"
        >
          <UIcon
            name="solar:check-circle-linear"
            class="h-8 w-8 text-success"
          />
          <p class="text-sm font-medium text-default">
            {{ t("planning.noShortages") }}
          </p>
          <p class="text-xs text-muted">{{ t("planning.noShortagesHint") }}</p>
        </div>

        <ul v-else class="divide-y divide-default">
          <li
            v-for="load in shortages"
            :key="load.equipmentId"
            class="flex flex-wrap items-center justify-between gap-2 py-3"
          >
            <div class="min-w-0">
              <NuxtLink
                :to="`/catalog/${load.equipmentId}`"
                class="block truncate text-sm font-medium text-default underline-offset-2 hover:text-primary hover:underline"
              >
                {{ load.name }}
              </NuxtLink>
              <p class="truncate font-mono text-xs text-muted">{{ load.sku }}</p>
            </div>
            <div class="flex items-center gap-3">
              <p class="text-sm tabular-nums text-toned">
                {{ t("planning.bookedQty") }}
                <span
                  class="font-semibold"
                  :class="load.overbooked ? 'text-error' : 'text-warning'"
                >
                  {{ load.committed }}
                </span>
                {{ t("common.of") }}
                <span class="text-muted">{{ load.totalQty }}</span>
                <span class="text-xs text-muted">
                  ({{ t("planning.availableQty") }} {{ load.availableQty }})
                </span>
              </p>
              <UBadge
                :color="load.overbooked ? 'error' : 'warning'"
                variant="subtle"
                size="xs"
              >
                {{ load.overbooked ? t("planning.overbooked") : t("planning.tight") }}
              </UBadge>
            </div>
          </li>
        </ul>
        <p v-if="shortages.length > 0" class="mt-3 text-xs text-muted">
          {{ t("planning.shortageHint") }}
        </p>
      </section>

      <!-- Upcoming projects (14 days) -->
      <section class="rounded-2xl border border-default bg-elevated p-5">
        <div class="mb-3 flex items-center justify-between gap-2">
          <h2 class="text-sm font-semibold text-default">
            {{ t("planning.upcomingProjects") }}
          </h2>
          <UButton
            to="/projects"
            variant="ghost"
            color="neutral"
            size="sm"
            trailing-icon="solar:alt-arrow-right-linear"
            :label="t('common.viewAll')"
          />
        </div>
        <p v-if="!upcoming?.length" class="py-4 text-center text-sm text-muted">
          {{ t("planning.noUpcoming") }}
        </p>
        <ul v-else class="divide-y divide-default">
          <li v-for="job in upcoming" :key="job.id">
            <NuxtLink
              :to="`/projects/${job.id}`"
              class="-mx-2 flex items-center gap-3 rounded-lg px-2 py-2.5 transition-colors hover:bg-muted/40"
            >
              <span class="w-24 shrink-0 text-xs font-medium tabular-nums text-muted">
                {{ formatDate(job.startDate) }}
              </span>
              <span class="min-w-0 flex-1 truncate text-sm text-default">
                {{ job.name }}
              </span>
              <StatusBadge :status="job.status" kind="project" />
            </NuxtLink>
          </li>
        </ul>
      </section>

      <!-- Booking schedule -->
      <section class="space-y-3">
        <div class="flex flex-wrap items-center gap-2">
          <UInput
            v-model="search"
            icon="solar:magnifier-linear"
            :placeholder="t('planning.searchPlaceholder')"
            class="w-full sm:w-72"
          />
          <USelect
            v-model="statusFilter"
            :items="statusOptions"
            :placeholder="t('planning.selectStatus')"
            class="w-full sm:w-44"
          />
          <UButton
            v-if="hasActiveFilters"
            variant="ghost"
            color="neutral"
            icon="solar:refresh-linear"
            :aria-label="t('common.clearFilters')"
            @click="clearFilters"
          />
        </div>

        <EmptyState
          v-if="filteredBookings.length === 0"
          :title="hasActiveFilters ? t('common.noFilterResults') : t('planning.noBookings')"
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

        <div v-else class="space-y-3">
          <!-- Desktop table (≥640px) -->
          <div class="hidden overflow-hidden rounded-2xl border border-default bg-elevated sm:block">
          <div class="overflow-x-auto">
            <table class="w-full text-sm">
              <thead>
                <tr class="border-b border-default text-left text-[11px] uppercase tracking-wider text-muted">
                  <th class="px-4 py-3 font-medium">{{ t("planning.equipment") }}</th>
                  <th class="px-4 py-3 font-medium">{{ t("planning.project") }}</th>
                  <th class="px-4 py-3 font-medium">{{ t("planning.period") }}</th>
                  <th class="px-4 py-3 text-right font-medium">{{ t("planning.bookedQty") }}</th>
                  <th class="px-4 py-3 text-right font-medium">{{ t("planning.availableQty") }}</th>
                  <th class="px-4 py-3 font-medium">{{ t("common.status") }}</th>
                  <th class="px-4 py-3 text-right font-medium">{{ t("common.actions") }}</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-default">
                <tr
                  v-for="booking in filteredBookings"
                  :key="booking.id"
                  class="cursor-pointer transition-colors hover:bg-muted/50"
                  @click="navigateTo(`/rentals/${booking.id}`)"
                >
                  <td class="px-4 py-3">
                    <NuxtLink
                      :to="`/rentals/${booking.id}`"
                      class="font-medium text-default underline-offset-2 hover:text-primary hover:underline"
                      @click.stop
                    >
                      {{ booking.equipment?.name ?? "—" }}
                    </NuxtLink>
                    <p class="font-mono text-xs text-muted">{{ booking.equipment?.sku }}</p>
                  </td>
                  <td class="px-4 py-3">
                    <p class="text-toned">{{ booking.project?.name ?? "—" }}</p>
                    <p class="font-mono text-xs text-muted">{{ booking.project?.code }}</p>
                  </td>
                  <td class="px-4 py-3 tabular-nums text-toned">
                    {{ formatDate(booking.startDate) }} – {{ formatDate(booking.endDate) }}
                  </td>
                  <td class="px-4 py-3 text-right tabular-nums text-toned">{{ booking.qty }}</td>
                  <td class="px-4 py-3 text-right tabular-nums">
                    <span
                      class="font-medium"
                      :class="
                        (equipmentById.get(booking.equipmentId)?.availableQty ?? 0) > 0
                          ? 'text-success'
                          : 'text-error'
                      "
                    >
                      {{ equipmentById.get(booking.equipmentId)?.availableQty ?? "—" }}
                    </span>
                  </td>
                  <td class="px-4 py-3">
                    <StatusBadge :status="booking.status" kind="rental" />
                  </td>
                  <td class="px-4 py-3 text-right">
                    <UButton
                      variant="ghost"
                      color="neutral"
                      size="sm"
                      icon="solar:eye-linear"
                      :aria-label="t('planning.viewRental')"
                      @click.stop="navigateTo(`/rentals/${booking.id}`)"
                    />
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <!-- Mobile list (<640px) -->
        <div class="space-y-2 sm:hidden">
          <div
            v-for="booking in filteredBookings"
            :key="booking.id"
            class="rounded-2xl border border-default bg-elevated p-4"
          >
            <div class="flex items-start justify-between gap-3">
              <div class="min-w-0">
                <NuxtLink
                  :to="`/rentals/${booking.id}`"
                  class="block truncate font-medium text-default"
                >
                  {{ booking.equipment?.name ?? "—" }}
                </NuxtLink>
                <p class="mt-0.5 truncate font-mono text-xs text-muted">
                  {{ booking.equipment?.sku }}
                </p>
              </div>
              <StatusBadge :status="booking.status" kind="rental" class="shrink-0" />
            </div>
            <div class="mt-3 flex items-center justify-between gap-2">
              <p class="min-w-0 truncate text-sm text-toned">
                {{ booking.project?.name ?? "—" }} · {{ booking.qty }}
              </p>
              <p class="shrink-0 text-xs tabular-nums text-muted">
                {{ formatDate(booking.startDate) }} – {{ formatDate(booking.endDate) }}
              </p>
            </div>
          </div>
        </div>
        </div>
      </section>
    </template>
  </div>
</template>

<script setup lang="ts">
import type { Equipment, Paginated, Rental, UpcomingJob } from "~/types/api";

const { t } = useI18n();
const { formatDate, formatNumber } = useFormat();

const PAGE_SIZE = 100;

// ── Data: active bookings (RESERVED + OUT), equipment stock, upcoming jobs ──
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

const {
  data: equipmentData,
  pending: equipmentPending,
  error: equipmentError,
  refresh: refreshEquipment,
} = await useFetch<Paginated<Equipment>>("/api/proxy/equipment", {
  query: { pageSize: PAGE_SIZE },
});

const { data: upcoming } =
  await useFetch<UpcomingJob[]>("/api/proxy/dashboard/upcoming");

const pending = computed(
  () => reservedPending.value || outPending.value || equipmentPending.value,
);
const error = computed(
  () => reservedError.value ?? outError.value ?? equipmentError.value,
);

const refresh = () => {
  refreshReserved();
  refreshOut();
  refreshEquipment();
};

// ── Derived: bookings + per-equipment load ──────────────────────
const activeBookings = computed<Rental[]>(() => [
  ...(reservedData.value?.items ?? []),
  ...(outData.value?.items ?? []),
]);

const sortedBookings = computed(() =>
  [...activeBookings.value].sort((a, b) =>
    a.startDate.localeCompare(b.startDate),
  ),
);

const equipmentById = computed(() => {
  const map = new Map<string, Equipment>();
  for (const item of equipmentData.value?.items ?? []) map.set(item.id, item);
  return map;
});

interface EquipmentLoad {
  equipmentId: string;
  name: string;
  sku: string;
  committed: number;
  totalQty: number;
  availableQty: number;
  /** committed > total stock — cannot be fulfilled */
  overbooked: boolean;
  /** committed > currently free stock — plan returns/checkouts carefully */
  tight: boolean;
}

const loads = computed<EquipmentLoad[]>(() => {
  const committedByEquipment = new Map<string, number>();
  for (const booking of activeBookings.value) {
    committedByEquipment.set(
      booking.equipmentId,
      (committedByEquipment.get(booking.equipmentId) ?? 0) + booking.qty,
    );
  }
  const result: EquipmentLoad[] = [];
  for (const [equipmentId, committed] of committedByEquipment) {
    const equipment = equipmentById.value.get(equipmentId);
    const totalQty = equipment?.totalQty ?? 0;
    const availableQty = equipment?.availableQty ?? 0;
    const overbooked = committed > totalQty;
    result.push({
      equipmentId,
      name: equipment?.name ?? "—",
      sku: equipment?.sku ?? "",
      committed,
      totalQty,
      availableQty,
      overbooked,
      tight: !overbooked && committed > availableQty,
    });
  }
  return result.sort((a, b) => b.committed - a.committed);
});

const shortages = computed(() =>
  loads.value.filter((load) => load.overbooked || load.tight),
);

// ── Stats ───────────────────────────────────────────────────────
const activeCount = computed(() => activeBookings.value.length);
const unitsOut = computed(
  () => outData.value?.items.reduce((sum, r) => sum + r.qty, 0) ?? 0,
);
const shortageCount = computed(() => shortages.value.length);
const upcomingCount = computed(() => upcoming.value?.length ?? 0);

// ── Filters (client-side over the fetched bookings) ─────────────
const search = ref("");
const statusFilter = ref("ALL");

const statusOptions = [
  { label: t("planning.allStatuses"), value: "ALL" },
  { label: t("rentalStatus.RESERVED"), value: "RESERVED" },
  { label: t("rentalStatus.OUT"), value: "OUT" },
];

const filteredBookings = computed(() => {
  const q = search.value.trim().toLowerCase();
  return sortedBookings.value.filter((booking) => {
    if (statusFilter.value !== "ALL" && booking.status !== statusFilter.value) {
      return false;
    }
    if (!q) return true;
    return (
      booking.equipment?.name.toLowerCase().includes(q) ||
      booking.equipment?.sku.toLowerCase().includes(q) ||
      booking.project?.name.toLowerCase().includes(q) ||
      booking.project?.code.toLowerCase().includes(q)
    );
  });
});

const hasActiveFilters = computed(
  () => search.value.trim() !== "" || statusFilter.value !== "ALL",
);

const clearFilters = () => {
  search.value = "";
  statusFilter.value = "ALL";
};
</script>
