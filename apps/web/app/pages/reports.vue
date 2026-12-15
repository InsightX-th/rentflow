<template>
  <div class="space-y-6">
    <PageHeader :title="t('reports.title')" :subtitle="t('reports.subtitle')">
      <template #actions>
        <UButton
          variant="ghost"
          color="neutral"
          icon="solar:refresh-linear"
          :aria-label="t('common.retry')"
          @click="() => refresh()"
        />
      </template>
    </PageHeader>

    <!-- Access denied for roles outside the reports matrix -->
    <div
      v-if="!allowed"
      class="flex flex-col items-center justify-center rounded-2xl border border-default bg-elevated px-6 py-12 text-center"
    >
      <div class="flex h-12 w-12 items-center justify-center rounded-full bg-muted">
        <UIcon name="solar:lock-linear" class="h-6 w-6 text-dimmed" />
      </div>
      <p class="mt-4 text-sm font-semibold text-default">
        {{ t("common.accessDenied") }}
      </p>
      <p class="mt-1 max-w-md text-sm text-muted">
        {{ t("common.accessDeniedHint") }}
      </p>
    </div>

    <ErrorState v-else-if="error" :message="String(error)" @retry="refresh" />

    <div v-else-if="pending" class="space-y-6">
      <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <USkeleton v-for="n in 3" :key="n" class="h-28 rounded-2xl" />
      </div>
      <USkeleton class="h-64 rounded-2xl" />
      <USkeleton class="h-48 rounded-2xl" />
    </div>

    <template v-else-if="allowed && stats">
      <!-- Finance stats (dashboard/stats already filters by role server-side) -->
      <section>
        <div class="mb-3 flex items-center gap-2">
          <h2 class="text-sm font-semibold text-default">
            {{ t("reports.financeSummary") }}
          </h2>
          <UBadge color="neutral" variant="subtle" size="xs">
            {{ t("reports.financeOnly") }}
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

      <!-- Invoice summary -->
      <section>
        <div class="mb-3 flex items-center justify-between gap-2">
          <h2 class="text-sm font-semibold text-default">
            {{ t("reports.invoiceSummary") }}
          </h2>
          <UButton
            to="/invoices"
            variant="ghost"
            color="neutral"
            size="sm"
            trailing-icon="solar:alt-arrow-right-linear"
            :label="t('common.viewAll')"
          />
        </div>
        <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
            :label="t('reports.paidTotal')"
            :value="formatMoney(summary?.paidTotal)"
            icon="solar:check-circle-linear"
            color="text-success"
          />
          <StatCard
            :label="t('reports.outstanding')"
            :value="formatMoney(summary?.outstanding)"
            icon="solar:bill-linear"
            color="text-warning"
          />
          <StatCard
            :label="t('dashboard.overdue')"
            :value="formatMoney(summary?.overdue)"
            icon="solar:clock-circle-linear"
            color="text-error"
          />
          <StatCard
            :label="t('reports.collectionRate')"
            :value="`${collectionRate}%`"
            icon="solar:chart-2-linear"
            color="text-primary"
          />
        </div>
      </section>

      <!-- Revenue trend (finance roles) -->
      <RevenueChart />

      <!-- Invoice breakdown -->
      <section class="rounded-2xl border border-default bg-elevated p-5">
        <div class="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 class="text-sm font-semibold text-default">
            {{ t("reports.invoiceBreakdown") }}
          </h2>
          <p class="text-xs tabular-nums text-muted">
            {{ t("reports.totalInvoices") }}: {{ formatNumber(totalInvoices) }}
            <template v-if="breakdown.length > 0">
              · {{ t("reports.avgInvoice") }}: {{ formatMoney(avgInvoice) }}
            </template>
          </p>
        </div>

        <p v-if="breakdown.length === 0" class="py-6 text-center text-sm text-muted">
          {{ t("reports.noInvoices") }}
        </p>
        <div v-else class="overflow-x-auto">
          <table class="w-full text-sm">
            <thead>
              <tr class="border-b border-default text-left text-[11px] uppercase tracking-wider text-muted">
                <th class="px-3 py-2 font-medium">{{ t("common.status") }}</th>
                <th class="px-3 py-2 text-right font-medium">{{ t("common.items") }}</th>
                <th class="px-3 py-2 text-right font-medium">{{ t("common.total") }}</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-default">
              <tr v-for="row in breakdown" :key="row.status">
                <td class="px-3 py-2.5">
                  <StatusBadge :status="row.status" kind="invoice" />
                </td>
                <td class="px-3 py-2.5 text-right tabular-nums text-toned">
                  {{ formatNumber(row.count) }}
                </td>
                <td class="px-3 py-2.5 text-right tabular-nums text-toned">
                  {{ formatMoney(row.total) }}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <!-- Upcoming jobs (14 days) -->
      <section class="rounded-2xl border border-default bg-elevated p-5">
        <div class="mb-3 flex items-center justify-between gap-2">
          <h2 class="text-sm font-semibold text-default">
            {{ t("reports.upcomingJobs") }}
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
          {{ t("reports.noUpcoming") }}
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
    </template>
  </div>
</template>

<script setup lang="ts">
import type {
  DashboardStats,
  Invoice,
  InvoiceSummary,
  Paginated,
  UpcomingJob,
} from "~/types/api";

const { t } = useI18n();
const { can } = useCan();
const { formatMoney, formatNumber, formatDate } = useFormat();

/** Reports aggregate finance data — OWNER / FINANCE / PROJECT_MANAGER only. */
const allowed = computed(() => can("reports"));

const { data: stats, pending, error, refresh } =
  await useFetch<DashboardStats>("/api/proxy/dashboard/stats");

const { data: summary } =
  await useFetch<InvoiceSummary>("/api/proxy/invoices/summary");

const { data: invoicesData } = await useFetch<Paginated<Invoice>>(
  "/api/proxy/invoices",
  { query: { pageSize: 100 } },
);

const { data: upcoming } =
  await useFetch<UpcomingJob[]>("/api/proxy/dashboard/upcoming");

// ── Invoice breakdown by status (client-side over the latest 100) ──
const statusOrder = [
  "DRAFT",
  "SENT",
  "PARTIAL",
  "PAID",
  "OVERDUE",
  "CANCELLED",
] as const;

const breakdown = computed(() =>
  statusOrder
    .map((status) => {
      const rows = (invoicesData.value?.items ?? []).filter(
        (invoice) => invoice.status === status,
      );
      return {
        status,
        count: rows.length,
        total: rows.reduce((sum, invoice) => sum + Number(invoice.total), 0),
      };
    })
    .filter((row) => row.count > 0),
);

const totalInvoices = computed(() => invoicesData.value?.total ?? 0);

const avgInvoice = computed(() => {
  const items = invoicesData.value?.items ?? [];
  if (items.length === 0) return 0;
  return items.reduce((sum, invoice) => sum + Number(invoice.total), 0) / items.length;
});

const collectionRate = computed(() => {
  const paid = summary.value?.paidTotal ?? 0;
  const outstanding = summary.value?.outstanding ?? 0;
  const total = paid + outstanding;
  return total > 0 ? Math.round((paid / total) * 100) : 0;
});
</script>
