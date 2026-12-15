<template>
  <div class="space-y-5">
    <PageHeader :title="t('invoices.title')" :subtitle="t('invoices.subtitle')">
      <template #actions>
        <UButton to="/invoices/payments" color="neutral" variant="soft">รายการรับชำระ</UButton>
        <ExportCsvButton endpoint="invoices" filename="invoices" :filters="query" :fields="[{ key: 'number', label: 'เลขที่' }, { key: 'customer.name', label: 'ลูกค้า' }, { key: 'status', label: 'สถานะ' }, { key: 'total', label: 'ยอดรวม' }, { key: 'paid', label: 'รับชำระ' }, { key: 'dueDate', label: 'ครบกำหนด' }]" />
        <UButton v-if="canWrite" color="primary" icon="solar:add-linear" @click="openCreate">
          {{ t("invoices.create") }}
        </UButton>
      </template>
    </PageHeader>

    <!-- Summary -->
    <div v-if="summary" class="grid gap-3 sm:grid-cols-3">
      <StatCard
        :label="t('invoices.outstanding')"
        :value="formatMoney(summary.outstanding)"
        icon="solar:bill-linear"
        color="text-warning"
      />
      <StatCard
        :label="t('invoices.overdue')"
        :value="formatMoney(summary.overdue)"
        icon="solar:clock-circle-linear"
        color="text-error"
      />
      <StatCard
        :label="t('invoices.paidTotal')"
        :value="formatMoney(summary.paidTotal)"
        icon="solar:check-circle-linear"
        color="text-success"
      />
    </div>

    <!-- Toolbar -->
    <div class="flex flex-wrap items-center gap-2">
      <UInput
        v-model="searchInput"
        :placeholder="t('invoices.searchPlaceholder')"
        icon="solar:magnifier-linear"
        class="w-full sm:w-72"
      />
      <USelect
        v-model="status"
        :items="statusOptions"
        :placeholder="t('common.status')"
        class="w-full sm:w-44"
        @update:model-value="onFilterChange"
      />
      <UButton
        variant="ghost"
        color="neutral"
        icon="solar:refresh-linear"
        :aria-label="t('common.retry')"
        @click="() => refresh()"
      />
    </div>

    <ErrorState v-if="error" :message="String(error)" @retry="refresh" />

    <div v-else-if="pending && !data" class="space-y-3">
      <USkeleton v-for="n in 5" :key="n" class="h-14 w-full rounded-xl" />
    </div>

    <EmptyState
      v-else-if="data && data.items.length === 0"
      :title="hasActiveFilters ? t('common.noFilterResults') : t('common.empty')"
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
      <UButton v-else-if="canWrite" color="primary" size="sm" @click="openCreate">
        {{ t("invoices.create") }}
      </UButton>
    </EmptyState>

    <div v-else-if="data">
      <!-- Desktop table (≥640px) -->
      <div class="hidden overflow-hidden rounded-2xl border border-default bg-elevated sm:block">
      <div class="overflow-x-auto">
        <table class="w-full text-sm">
          <thead>
            <tr class="border-b border-default text-left text-[11px] uppercase tracking-wider text-muted">
              <th class="px-4 py-3 font-medium">{{ t("invoices.number") }}</th>
              <th class="px-4 py-3 font-medium">{{ t("invoices.customer") }}</th>
              <th class="px-4 py-3 font-medium">{{ t("invoices.project") }}</th>
              <th class="px-4 py-3 font-medium">{{ t("invoices.dueDate") }}</th>
              <th class="px-4 py-3 text-right font-medium">{{ t("invoices.total") }}</th>
              <th class="px-4 py-3 text-right font-medium">{{ t("invoices.paid") }}</th>
              <th class="px-4 py-3 font-medium">{{ t("common.status") }}</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-default">
            <tr
              v-for="inv in data.items"
              :key="inv.id"
              class="cursor-pointer transition-colors hover:bg-muted/50"
              @click="router.push(`/invoices/${inv.id}`)"
            >
              <td class="px-4 py-3">
                <NuxtLink
                  :to="`/invoices/${inv.id}`"
                  class="font-mono text-xs font-medium text-default underline-offset-2 hover:text-primary hover:underline"
                  @click.stop
                >
                  {{ inv.number }}
                </NuxtLink>
              </td>
              <td class="px-4 py-3 font-medium text-default">{{ inv.customer?.name ?? "—" }}</td>
              <td class="px-4 py-3 text-toned">{{ inv.project?.name ?? "—" }}</td>
              <td class="px-4 py-3 text-toned tabular-nums">{{ formatDate(inv.dueDate) }}</td>
              <td class="px-4 py-3 text-right font-semibold text-default tabular-nums">{{ formatMoney(inv.total) }}</td>
              <td class="px-4 py-3 text-right text-success tabular-nums">{{ formatMoney(inv.paid) }}</td>
              <td class="px-4 py-3">
                <StatusBadge :status="inv.status" kind="invoice" />
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <div class="px-4 pb-4">
        <PaginationBar v-model:page="page" :page-size="PAGE_SIZE" :total="data.total" />
      </div>
      </div>

      <!-- Mobile list (<640px): two-line items -->
      <div class="space-y-2 sm:hidden">
        <div
          v-for="inv in data.items"
          :key="inv.id"
          class="rounded-2xl border border-default bg-elevated p-4"
        >
          <div class="flex items-start justify-between gap-3">
            <div class="min-w-0">
              <NuxtLink
                :to="`/invoices/${inv.id}`"
                class="block truncate font-mono text-xs font-medium text-default"
              >
                {{ inv.number }}
              </NuxtLink>
              <p class="mt-0.5 truncate text-sm font-medium text-default">
                {{ inv.customer?.name ?? "—" }}
              </p>
            </div>
            <StatusBadge :status="inv.status" kind="invoice" class="shrink-0" />
          </div>
          <div class="mt-3 flex items-center justify-between gap-2">
            <p class="min-w-0 truncate text-xs text-muted">
              {{ inv.project?.name ?? "—" }} · {{ formatDate(inv.dueDate) }}
            </p>
            <p class="shrink-0 text-sm font-semibold text-default tabular-nums">
              {{ formatMoney(inv.total) }}
            </p>
          </div>
        </div>
        <div class="px-1 pt-1">
          <PaginationBar v-model:page="page" :page-size="PAGE_SIZE" :total="data.total" />
        </div>
      </div>
    </div>

    <!-- ── Create modal ───────────────────────────────────── -->
    <UModal v-model:open="modalOpen" :title="t('invoices.create')">
      <template #body>
        <UForm :state="form" :schema="schema" class="space-y-4" @submit="onSubmit">
          <UAlert v-if="formError" :title="formError" color="error" variant="subtle" icon="solar:danger-triangle-linear" />

          <div class="grid gap-4 sm:grid-cols-2">
            <UFormField :label="t('invoices.number')" name="number" required>
              <UInput v-model="form.number" class="w-full" placeholder="INV-0001" />
            </UFormField>
            <UFormField :label="t('common.status')" name="status">
              <USelect
                v-model="form.status"
                :items="[
                  { label: t('invoiceStatus.DRAFT'), value: 'DRAFT' },
                  { label: t('invoiceStatus.SENT'), value: 'SENT' },
                ]"
                class="w-full"
              />
            </UFormField>
          </div>

          <UFormField :label="t('invoices.customer')" name="customerId" required>
            <USelect v-model="form.customerId" :items="customerOptions" class="w-full" />
          </UFormField>

          <UFormField :label="t('invoices.project')" name="projectId">
            <USelect v-model="form.projectId" :items="projectOptions" class="w-full" />
          </UFormField>

          <div class="grid gap-4 sm:grid-cols-2">
            <UFormField :label="t('invoices.subtotal')" name="subtotal" required :hint="t('common.thb')">
              <UInput v-model="form.subtotal" type="number" min="0" class="w-full" />
            </UFormField>
            <UFormField :label="t('invoices.vat')" name="vat" :hint="t('common.thb')">
              <UInput v-model="form.vat" type="number" min="0" class="w-full" />
            </UFormField>
          </div>

          <div class="grid gap-4 sm:grid-cols-2">
            <UFormField :label="t('invoices.issueDate')" name="issueDate">
              <UInput v-model="form.issueDate" type="date" class="w-full" />
            </UFormField>
            <UFormField :label="t('invoices.dueDate')" name="dueDate" required>
              <UInput v-model="form.dueDate" type="date" class="w-full" />
            </UFormField>
          </div>

          <UFormField :label="t('invoices.notes')" name="notes">
            <UTextarea v-model="form.notes" :rows="2" class="w-full" />
          </UFormField>

          <div class="flex justify-end gap-2">
            <UButton variant="outline" color="neutral" @click="modalOpen = false">
              {{ t("common.cancel") }}
            </UButton>
            <UButton type="submit" color="primary" :loading="saving">
              {{ t("common.create") }}
            </UButton>
          </div>
        </UForm>
      </template>
    </UModal>
  </div>
</template>

<script setup lang="ts">
import { z } from "zod";
import type { Customer, Invoice, InvoiceSummary, Paginated, Project } from "~/types/api";

const { t } = useI18n();
const { can } = useCan();
const { formatMoney, formatDate } = useFormat();
const api = useApi();
const toast = useToast();
const router = useRouter();

const PAGE_SIZE = 20;
const canWrite = computed(() => can("invoices", "write"));

const page = ref(1);
const searchInput = ref("");
const search = ref("");
const status = ref("ALL");

let searchTimer: ReturnType<typeof setTimeout> | undefined;
watch(searchInput, (value) => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => {
    search.value = value.trim();
    page.value = 1;
  }, 300);
});

const onFilterChange = () => {
  page.value = 1;
};

const statusOptions = computed(() => [
  { label: t("invoices.allStatuses"), value: "ALL" },
  ...["DRAFT", "SENT", "PARTIAL", "PAID", "OVERDUE", "CANCELLED"].map((s) => ({
    label: t(`invoiceStatus.${s}`),
    value: s,
  })),
]);

const query = computed(() => ({
  page: page.value,
  pageSize: PAGE_SIZE,
  search: search.value || undefined,
  status: status.value === "ALL" ? undefined : status.value,
}));

const { data, pending, error, refresh } = await useFetch<Paginated<Invoice>>(
  "/api/proxy/invoices",
  { query },
);

const hasActiveFilters = computed(
  () => search.value !== "" || status.value !== "ALL",
);

const clearFilters = () => {
  searchInput.value = "";
  search.value = "";
  status.value = "ALL";
  page.value = 1;
};

const { data: summary } = await useFetch<InvoiceSummary>("/api/proxy/invoices/summary");

// ── Create modal ─────────────────────────────────────────────
const modalOpen = ref(false);

const { data: customerData } = await useFetch<Paginated<Customer>>(
  "/api/proxy/customers",
  { query: { pageSize: 100 }, enabled: canWrite },
);
const customerOptions = computed(() =>
  (customerData.value?.items ?? []).map((c) => ({ label: c.name, value: c.id })),
);

const { data: projectData } = await useFetch<Paginated<Project>>(
  "/api/proxy/projects",
  { query: { pageSize: 100 }, enabled: canWrite },
);

const emptyForm = () => ({
  number: "",
  customerId: "",
  projectId: "ALL",
  subtotal: "",
  vat: "",
  issueDate: "",
  dueDate: "",
  status: "DRAFT",
  notes: "",
});
const form = reactive(emptyForm());

// Projects are filtered to the selected customer (the API enforces this).
const projectOptions = computed(() => {
  const projects = projectData.value?.items ?? [];
  const filtered = form.customerId
    ? projects.filter((p) => p.customerId === form.customerId)
    : projects;
  return [
    { label: "—", value: "ALL" },
    ...filtered.map((p) => ({ label: `${p.code} — ${p.name}`, value: p.id })),
  ];
});

const schema = z.object({
  number: z.string().min(1, t("common.required")),
  customerId: z.string().min(1, t("common.required")),
  subtotal: z.string().min(1, t("common.required")),
  dueDate: z.string().min(1, t("common.required")),
});

const openCreate = () => {
  Object.assign(form, emptyForm());
  formError.value = "";
  modalOpen.value = true;
};

const saving = ref(false);
const formError = ref("");

const errorMessage = (err: unknown): string => {
  const d = (err as { data?: { message?: string | string[] } })?.data;
  const message = Array.isArray(d?.message) ? d.message[0] : d?.message;
  return message || t("common.error");
};

const onSubmit = async () => {
  formError.value = "";
  saving.value = true;
  try {
    const body: Record<string, unknown> = {
      number: form.number.trim(),
      customerId: form.customerId,
      subtotal: Number(form.subtotal),
      dueDate: form.dueDate,
    };
    if (form.vat !== "") body.vat = Number(form.vat);
    if (form.projectId && form.projectId !== "ALL") body.projectId = form.projectId;
    if (form.issueDate) body.issueDate = form.issueDate;
    if (form.status) body.status = form.status;
    if (form.notes.trim()) body.notes = form.notes.trim();

    const invoice = await api.createInvoice(body);
    toast.add({ title: t("invoices.saved"), color: "success", icon: "solar:check-circle-linear" });
    modalOpen.value = false;
    await router.push(`/invoices/${invoice.id}`);
  } catch (err) {
    formError.value = errorMessage(err);
  } finally {
    saving.value = false;
  }
};
</script>
