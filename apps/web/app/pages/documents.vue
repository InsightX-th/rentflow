<template>
  <div class="space-y-6">
    <PageHeader :title="t('documents.title')" :subtitle="t('documents.subtitle')">
      <template #actions>
        <UButton
          variant="ghost"
          color="neutral"
          icon="solar:refresh-linear"
          :aria-label="t('common.retry')"
          @click="refreshActive"
        />
      </template>
    </PageHeader>

    <!-- Tabs (segmented control) -->
    <div class="flex w-fit flex-wrap gap-1 rounded-xl border border-default bg-elevated p-1">
      <UButton
        v-for="item in tabs"
        :key="item.id"
        :variant="tab === item.id ? 'subtle' : 'ghost'"
        :color="tab === item.id ? 'primary' : 'neutral'"
        size="sm"
        :icon="item.icon"
        :label="item.label"
        @click="tab = item.id"
      />
    </div>

    <div class="flex justify-end">
      <UButton
        :to="manageLink"
        variant="ghost"
        color="neutral"
        size="sm"
        trailing-icon="solar:alt-arrow-right-linear"
        :label="manageLabel"
      />
    </div>

    <!-- Toolbar -->
    <div class="flex flex-wrap items-center gap-2">
      <UInput
        v-model="search"
        icon="solar:magnifier-linear"
        :placeholder="t('documents.searchPlaceholder')"
        class="w-full sm:w-64"
      />
      <USelect
        v-model="status"
        :items="statusOptions"
        :placeholder="t('documents.selectStatus')"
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

    <!-- ── Quotations tab ─────────────────────────────────────── -->
    <template v-if="tab === 'quotations'">
      <ErrorState v-if="quotationError" :message="String(quotationError)" @retry="refreshQuotations" />

      <div v-else-if="quotationPending && !quotationData" class="space-y-3">
        <USkeleton v-for="n in 5" :key="n" class="h-14 w-full rounded-xl" />
      </div>

      <EmptyState
        v-else-if="quotationData && quotationData.items.length === 0"
        :title="hasActiveFilters ? t('common.noFilterResults') : t('documents.noDocuments')"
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

      <div v-else-if="quotationData" class="space-y-3">
        <div class="hidden overflow-hidden rounded-2xl border border-default bg-elevated sm:block">
          <div class="overflow-x-auto">
            <table class="w-full text-sm">
              <thead>
                <tr class="border-b border-default text-left text-[11px] uppercase tracking-wider text-muted">
                  <th class="px-4 py-3 font-medium">{{ t("documents.number") }}</th>
                  <th class="px-4 py-3 font-medium">{{ t("documents.docTitle") }}</th>
                  <th class="px-4 py-3 font-medium">{{ t("documents.project") }}</th>
                  <th class="px-4 py-3 text-right font-medium">{{ t("documents.total") }}</th>
                  <th class="px-4 py-3 font-medium">{{ t("common.status") }}</th>
                  <th class="px-4 py-3 font-medium">{{ t("documents.updated") }}</th>
                  <th class="px-4 py-3 text-right font-medium">{{ t("common.actions") }}</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-default">
                <tr
                  v-for="q in quotationData.items"
                  :key="q.id"
                  class="transition-colors hover:bg-muted/50"
                >
                  <td class="px-4 py-3">
                    <NuxtLink
                      :to="manageLink"
                      class="font-mono text-xs font-medium text-primary underline-offset-2 hover:underline"
                    >
                      {{ q.number }}
                    </NuxtLink>
                  </td>
                  <td class="px-4 py-3">
                    <p class="max-w-52 truncate text-toned">{{ q.title }}</p>
                    <p v-if="q.customer" class="max-w-52 truncate text-xs text-muted">
                      {{ q.customer.name }}
                    </p>
                  </td>
                  <td class="px-4 py-3">
                    <p v-if="q.project" class="max-w-40 truncate text-toned">{{ q.project.name }}</p>
                    <p v-else class="text-xs text-muted">—</p>
                  </td>
                  <td class="px-4 py-3 text-right tabular-nums text-toned">
                    {{ formatMoney(q.total) }}
                  </td>
                  <td class="px-4 py-3">
                    <StatusBadge :status="q.status" kind="quotation" />
                  </td>
                  <td class="px-4 py-3 text-xs tabular-nums text-muted">
                    {{ formatDate(q.updatedAt) }}
                  </td>
                  <td class="px-4 py-3 text-right">
                    <div class="flex justify-end gap-1">
                      <UButton
                        variant="ghost"
                        color="neutral"
                        size="sm"
                        icon="solar:download-linear"
                        :aria-label="t('common.downloadPdf')"
                        @click="downloadPdf('quotations', q.id)"
                      />
                      <UButton
                        :to="manageLink"
                        variant="ghost"
                        color="neutral"
                        size="sm"
                        icon="solar:eye-linear"
                        :aria-label="t('documents.open')"
                      />
                    </div>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <div class="px-4 pb-4">
            <PaginationBar v-model:page="page" :page-size="PAGE_SIZE" :total="quotationData.total" />
          </div>
        </div>

        <!-- Mobile -->
        <div class="space-y-2 sm:hidden">
          <div
            v-for="q in quotationData.items"
            :key="q.id"
            class="rounded-2xl border border-default bg-elevated p-4"
          >
            <div class="flex items-start justify-between gap-3">
              <div class="min-w-0">
                <p class="truncate font-mono text-xs font-medium text-primary">{{ q.number }}</p>
                <p class="mt-0.5 truncate text-sm font-medium text-default">{{ q.title }}</p>
              </div>
              <StatusBadge :status="q.status" kind="quotation" class="shrink-0" />
            </div>
            <div class="mt-3 flex items-center justify-between gap-2">
              <p class="min-w-0 truncate text-sm text-toned">
                {{ q.customer?.name ?? "—" }} · {{ formatMoney(q.total) }}
              </p>
              <UButton
                variant="ghost"
                color="neutral"
                size="xs"
                icon="solar:download-linear"
                :aria-label="t('common.downloadPdf')"
                @click="downloadPdf('quotations', q.id)"
              />
            </div>
          </div>
          <div class="px-1 pt-1">
            <PaginationBar v-model:page="page" :page-size="PAGE_SIZE" :total="quotationData.total" />
          </div>
        </div>
      </div>
    </template>

    <!-- ── Contracts tab ──────────────────────────────────────── -->
    <template v-else-if="tab === 'contracts'">
      <ErrorState v-if="contractError" :message="String(contractError)" @retry="refreshContracts" />

      <div v-else-if="contractPending && !contractData" class="space-y-3">
        <USkeleton v-for="n in 5" :key="n" class="h-14 w-full rounded-xl" />
      </div>

      <EmptyState
        v-else-if="contractData && contractData.items.length === 0"
        :title="hasActiveFilters ? t('common.noFilterResults') : t('documents.noDocuments')"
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

      <div v-else-if="contractData" class="space-y-3">
        <div class="hidden overflow-hidden rounded-2xl border border-default bg-elevated sm:block">
          <div class="overflow-x-auto">
            <table class="w-full text-sm">
              <thead>
                <tr class="border-b border-default text-left text-[11px] uppercase tracking-wider text-muted">
                  <th class="px-4 py-3 font-medium">{{ t("documents.number") }}</th>
                  <th class="px-4 py-3 font-medium">{{ t("documents.docTitle") }}</th>
                  <th class="px-4 py-3 font-medium">{{ t("documents.project") }}</th>
                  <th class="px-4 py-3 text-right font-medium">{{ t("documents.total") }}</th>
                  <th class="px-4 py-3 font-medium">{{ t("common.status") }}</th>
                  <th class="px-4 py-3 font-medium">{{ t("documents.updated") }}</th>
                  <th class="px-4 py-3 text-right font-medium">{{ t("common.actions") }}</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-default">
                <tr
                  v-for="c in contractData.items"
                  :key="c.id"
                  class="transition-colors hover:bg-muted/50"
                >
                  <td class="px-4 py-3">
                    <NuxtLink
                      :to="manageLink"
                      class="font-mono text-xs font-medium text-primary underline-offset-2 hover:underline"
                    >
                      {{ c.number }}
                    </NuxtLink>
                  </td>
                  <td class="px-4 py-3">
                    <p class="max-w-52 truncate text-toned">{{ c.title }}</p>
                  </td>
                  <td class="px-4 py-3">
                    <p class="max-w-40 truncate text-toned">{{ c.project?.name ?? "—" }}</p>
                    <p class="max-w-40 truncate font-mono text-xs text-muted">{{ c.project?.code }}</p>
                  </td>
                  <td class="px-4 py-3 text-right tabular-nums text-toned">
                    {{ formatMoney(c.total) }}
                  </td>
                  <td class="px-4 py-3">
                    <StatusBadge :status="c.status" kind="contract" />
                  </td>
                  <td class="px-4 py-3 text-xs tabular-nums text-muted">
                    {{ formatDate(c.updatedAt) }}
                  </td>
                  <td class="px-4 py-3 text-right">
                    <div class="flex justify-end gap-1">
                      <UButton
                        variant="ghost"
                        color="neutral"
                        size="sm"
                        icon="solar:download-linear"
                        :aria-label="t('common.downloadPdf')"
                        @click="downloadPdf('contracts', c.id)"
                      />
                      <UButton
                        :to="manageLink"
                        variant="ghost"
                        color="neutral"
                        size="sm"
                        icon="solar:eye-linear"
                        :aria-label="t('documents.open')"
                      />
                    </div>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <div class="px-4 pb-4">
            <PaginationBar v-model:page="page" :page-size="PAGE_SIZE" :total="contractData.total" />
          </div>
        </div>

        <!-- Mobile -->
        <div class="space-y-2 sm:hidden">
          <div
            v-for="c in contractData.items"
            :key="c.id"
            class="rounded-2xl border border-default bg-elevated p-4"
          >
            <div class="flex items-start justify-between gap-3">
              <div class="min-w-0">
                <p class="truncate font-mono text-xs font-medium text-primary">{{ c.number }}</p>
                <p class="mt-0.5 truncate text-sm font-medium text-default">{{ c.title }}</p>
              </div>
              <StatusBadge :status="c.status" kind="contract" class="shrink-0" />
            </div>
            <div class="mt-3 flex items-center justify-between gap-2">
              <p class="min-w-0 truncate text-sm text-toned">
                {{ c.project?.name ?? "—" }} · {{ formatMoney(c.total) }}
              </p>
              <UButton
                variant="ghost"
                color="neutral"
                size="xs"
                icon="solar:download-linear"
                :aria-label="t('common.downloadPdf')"
                @click="downloadPdf('contracts', c.id)"
              />
            </div>
          </div>
          <div class="px-1 pt-1">
            <PaginationBar v-model:page="page" :page-size="PAGE_SIZE" :total="contractData.total" />
          </div>
        </div>
      </div>
    </template>

    <!-- ── Invoices tab ───────────────────────────────────────── -->
    <template v-else>
      <ErrorState v-if="invoiceError" :message="String(invoiceError)" @retry="refreshInvoices" />

      <div v-else-if="invoicePending && !invoiceData" class="space-y-3">
        <USkeleton v-for="n in 5" :key="n" class="h-14 w-full rounded-xl" />
      </div>

      <EmptyState
        v-else-if="invoiceData && invoiceData.items.length === 0"
        :title="hasActiveFilters ? t('common.noFilterResults') : t('documents.noDocuments')"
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

      <div v-else-if="invoiceData" class="space-y-3">
        <div class="hidden overflow-hidden rounded-2xl border border-default bg-elevated sm:block">
          <div class="overflow-x-auto">
            <table class="w-full text-sm">
              <thead>
                <tr class="border-b border-default text-left text-[11px] uppercase tracking-wider text-muted">
                  <th class="px-4 py-3 font-medium">{{ t("documents.number") }}</th>
                  <th class="px-4 py-3 font-medium">{{ t("documents.customer") }}</th>
                  <th class="px-4 py-3 font-medium">{{ t("documents.project") }}</th>
                  <th class="px-4 py-3 text-right font-medium">{{ t("documents.total") }}</th>
                  <th class="px-4 py-3 font-medium">{{ t("common.status") }}</th>
                  <th class="px-4 py-3 font-medium">{{ t("invoices.dueDate") }}</th>
                  <th class="px-4 py-3 text-right font-medium">{{ t("common.actions") }}</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-default">
                <tr
                  v-for="inv in invoiceData.items"
                  :key="inv.id"
                  class="cursor-pointer transition-colors hover:bg-muted/50"
                  @click="navigateTo(`/invoices/${inv.id}`)"
                >
                  <td class="px-4 py-3">
                    <NuxtLink
                      :to="`/invoices/${inv.id}`"
                      class="font-mono text-xs font-medium text-primary underline-offset-2 hover:underline"
                      @click.stop
                    >
                      {{ inv.number }}
                    </NuxtLink>
                  </td>
                  <td class="px-4 py-3">
                    <p class="max-w-44 truncate text-toned">{{ inv.customer?.name ?? "—" }}</p>
                  </td>
                  <td class="px-4 py-3">
                    <p class="max-w-40 truncate text-toned">{{ inv.project?.name ?? "—" }}</p>
                  </td>
                  <td class="px-4 py-3 text-right tabular-nums text-toned">
                    {{ formatMoney(inv.total) }}
                  </td>
                  <td class="px-4 py-3">
                    <StatusBadge :status="inv.status" kind="invoice" />
                  </td>
                  <td class="px-4 py-3 text-xs tabular-nums text-muted">
                    {{ formatDate(inv.dueDate) }}
                  </td>
                  <td class="px-4 py-3 text-right">
                    <UButton
                      variant="ghost"
                      color="neutral"
                      size="sm"
                      icon="solar:eye-linear"
                      :aria-label="t('documents.open')"
                      @click.stop="navigateTo(`/invoices/${inv.id}`)"
                    />
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <div class="px-4 pb-4">
            <PaginationBar v-model:page="page" :page-size="PAGE_SIZE" :total="invoiceData.total" />
          </div>
        </div>

        <!-- Mobile -->
        <div class="space-y-2 sm:hidden">
          <div
            v-for="inv in invoiceData.items"
            :key="inv.id"
            class="rounded-2xl border border-default bg-elevated p-4"
            @click="navigateTo(`/invoices/${inv.id}`)"
          >
            <div class="flex items-start justify-between gap-3">
              <div class="min-w-0">
                <p class="truncate font-mono text-xs font-medium text-primary">{{ inv.number }}</p>
                <p class="mt-0.5 truncate text-sm font-medium text-default">
                  {{ inv.customer?.name ?? "—" }}
                </p>
              </div>
              <StatusBadge :status="inv.status" kind="invoice" class="shrink-0" />
            </div>
            <div class="mt-3 flex items-center justify-between gap-2">
              <p class="min-w-0 truncate text-sm text-toned">{{ formatMoney(inv.total) }}</p>
              <p class="shrink-0 text-xs tabular-nums text-muted">
                {{ formatDate(inv.dueDate) }}
              </p>
            </div>
          </div>
          <div class="px-1 pt-1">
            <PaginationBar v-model:page="page" :page-size="PAGE_SIZE" :total="invoiceData.total" />
          </div>
        </div>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import type {
  Invoice,
  Paginated,
  Quotation,
  RentalContract,
} from "~/types/api";

const { t } = useI18n();
const { can } = useCan();
const { formatMoney, formatDate } = useFormat();

const canReadInvoices = computed(() => can("invoices"));

type Tab = "quotations" | "contracts" | "invoices";
const tab = ref<Tab>("quotations");

const tabs = computed(() => {
  const base: Array<{ id: Tab; label: string; icon: string }> = [
    { id: "quotations", label: t("documents.tabQuotations"), icon: "solar:document-text-linear" },
    { id: "contracts", label: t("documents.tabContracts"), icon: "solar:shield-check-linear" },
  ];
  if (canReadInvoices.value) {
    base.push({ id: "invoices", label: t("documents.tabInvoices"), icon: "solar:bill-linear" });
  }
  return base;
});

const PAGE_SIZE = 20;

// ── Shared filters (reset when switching tabs) ──────────────────
const search = ref("");
const status = ref("ALL");
const page = ref(1);

watch(tab, () => {
  search.value = "";
  status.value = "ALL";
  page.value = 1;
});

const baseQuery = computed(() => ({
  page: page.value,
  pageSize: PAGE_SIZE,
  search: search.value.trim() || undefined,
  status: status.value === "ALL" ? undefined : status.value,
}));

const {
  data: quotationData,
  pending: quotationPending,
  error: quotationError,
  refresh: refreshQuotations,
} = await useFetch<Paginated<Quotation>>("/api/proxy/rentals/quotations", {
  query: baseQuery,
});

const {
  data: contractData,
  pending: contractPending,
  error: contractError,
  refresh: refreshContracts,
} = await useFetch<Paginated<RentalContract>>("/api/proxy/rentals/contracts", {
  query: baseQuery,
});

const {
  data: invoiceData,
  pending: invoicePending,
  error: invoiceError,
  refresh: refreshInvoices,
} = await useFetch<Paginated<Invoice>>("/api/proxy/invoices", {
  query: baseQuery,
});

const statusOptions = computed(() => {
  const all = { label: t("documents.allStatuses"), value: "ALL" };
  if (tab.value === "quotations") {
    return [
      all,
      ...(["DRAFT", "SENT", "ACCEPTED", "REJECTED", "EXPIRED"] as const).map((s) => ({
        label: t(`quotationStatus.${s}`),
        value: s,
      })),
    ];
  }
  if (tab.value === "contracts") {
    return [
      all,
      ...(["DRAFT", "ACTIVE", "COMPLETED", "TERMINATED"] as const).map((s) => ({
        label: t(`contractStatus.${s}`),
        value: s,
      })),
    ];
  }
  return [
    all,
    ...(["DRAFT", "SENT", "PARTIAL", "PAID", "OVERDUE", "CANCELLED"] as const).map((s) => ({
      label: t(`invoiceStatus.${s}`),
      value: s,
    })),
  ];
});

const hasActiveFilters = computed(
  () => search.value.trim() !== "" || status.value !== "ALL",
);

const clearFilters = () => {
  search.value = "";
  status.value = "ALL";
  page.value = 1;
};

const refreshActive = () => {
  if (tab.value === "quotations") refreshQuotations();
  else if (tab.value === "contracts") refreshContracts();
  else refreshInvoices();
};

const downloadPdf = (kind: "quotations" | "contracts", id: string) => {
  const link = document.createElement("a");
  link.href = `/api/proxy/rentals/${kind}/${id}/pdf`;
  link.download = "";
  document.body.append(link);
  link.click();
  link.remove();
};

const manageLink = computed(() => {
  if (tab.value === "quotations") return "/rentals/quotations";
  if (tab.value === "contracts") return "/rentals/contracts";
  return "/invoices";
});

const manageLabel = computed(() => {
  if (tab.value === "quotations") return t("documents.manageQuotations");
  if (tab.value === "contracts") return t("documents.manageContracts");
  return t("documents.manageInvoices");
});
</script>
