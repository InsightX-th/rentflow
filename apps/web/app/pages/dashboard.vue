<template>
  <div class="space-y-6">
    <PageHeader :title="`${t('dashboard.greeting')}, ${user?.name ?? ''}`" :subtitle="today">
      <template #actions>
        <UButton to="/projects/new" color="primary" icon="solar:add-linear">
          {{ t("dashboard.newProject") }}
        </UButton>
      </template>
    </PageHeader>

    <ErrorState v-if="error" :message="String(error)" @retry="refresh" />

    <div v-else-if="pending" class="space-y-6">
      <USkeleton class="h-40 rounded-2xl" />
      <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <USkeleton v-for="n in 3" :key="n" class="h-28 rounded-2xl" />
      </div>
      <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <USkeleton v-for="n in 4" :key="n" class="h-28 rounded-2xl" />
      </div>
      <USkeleton class="h-64 rounded-2xl" />
    </div>

    <template v-else-if="stats">
      <DashboardOperations />
      <!-- Upcoming jobs (next 14 days) — shown first -->
      <section class="rounded-2xl border border-default bg-elevated p-5">
        <div class="mb-3 flex items-center justify-between gap-2">
          <h2 class="text-sm font-semibold text-default">
            {{ t("dashboard.upcomingJobs") }}
          </h2>
          <UButton
            to="/projects"
            variant="ghost"
            color="neutral"
            size="sm"
            :label="t('dashboard.viewProjects')"
            trailing-icon="solar:alt-arrow-right-linear"
          />
        </div>

        <p v-if="!upcoming?.length" class="py-6 text-center text-sm text-muted">
          {{ t("dashboard.upcomingEmpty") }}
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

      <!-- Financial stats (OWNER / FINANCE / PROJECT_MANAGER only) -->
      <section v-if="showFinance">
        <div class="mb-3 flex items-center gap-2">
          <h2 class="text-sm font-semibold text-default">{{ t("invoices.summary") }}</h2>
          <UBadge color="neutral" variant="subtle" size="xs">
            {{ t("dashboard.financeOnly") }}
          </UBadge>
        </div>
        <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <StatCard
            :label="t('dashboard.revenueThisMonth')"
            :value="formatMoney(stats.revenueThisMonth)"
            :sub="`${t('dashboard.revenueLastMonth')} ${formatMoney(stats.revenueLastMonth)}`"
            icon="solar:wallet-linear"
            color="text-success"
            to="/invoices"
          />
          <StatCard
            :label="t('dashboard.receivables')"
            :value="formatMoney(stats.receivables)"
            icon="solar:bill-linear"
            color="text-warning"
            to="/invoices"
          />
          <StatCard
            :label="t('dashboard.overdue')"
            :value="formatMoney(stats.overdue)"
            icon="solar:clock-circle-linear"
            color="text-error"
            to="/invoices"
          />
        </div>
      </section>

      <!-- Equipment + projects -->
      <section>
        <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
            :label="t('dashboard.equipmentOut')"
            :value="`${formatNumber(stats.equipmentOut)} / ${formatNumber(stats.equipmentTotal)}`"
            :sub="`${t('dashboard.equipmentAvailable')} ${formatNumber(stats.equipmentAvailable)}`"
            icon="solar:box-linear"
            color="text-primary"
            to="/catalog"
          />
          <StatCard
            :label="t('dashboard.equipmentMaintenance')"
            :value="formatNumber(stats.equipmentMaintenance)"
            icon="solar:wrench-linear"
            color="text-warning"
            to="/inventory"
          />
          <StatCard
            :label="t('dashboard.activeProjects')"
            :value="formatNumber(stats.activeProjects)"
            icon="solar:case-linear"
            color="text-info"
            to="/projects"
          />
          <StatCard
            :label="t('dashboard.upcomingJobs')"
            :value="formatNumber(stats.upcomingJobs)"
            icon="solar:calendar-linear"
            color="text-accent"
            to="/projects"
          />
        </div>
      </section>

      <!-- Revenue trend (finance roles only) -->
      <RevenueChart v-if="canSeeFinance" />
    </template>
  </div>
</template>

<script setup lang="ts">
import type { DashboardStats, UpcomingJob } from "~/types/api";

const { user } = useAuth();
const { t } = useI18n();
const { formatMoney, formatNumber, formatDate } = useFormat();

const { data: stats, pending, error, refresh } =
  await useFetch<DashboardStats>("/api/proxy/dashboard/stats");

const { data: upcoming } =
  await useFetch<UpcomingJob[]>("/api/proxy/dashboard/upcoming");

const canSeeFinance = computed(() => {
  const role = user.value?.role;
  return role === "OWNER" || role === "FINANCE" || role === "PROJECT_MANAGER";
});

const showFinance = computed(() => stats.value?.revenueThisMonth !== undefined);

const today = computed(() =>
  new Intl.DateTimeFormat("th-TH", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date()),
);
</script>
