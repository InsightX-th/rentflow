<template>
  <div class="space-y-5">
    <PageHeader :title="t('quotations.title')" :subtitle="t('quotations.subtitle')">
      <template #actions>
        <ExportCsvButton endpoint="rentals/quotations" filename="quotations" :filters="query" :fields="[{ key: 'number', label: 'เลขที่' }, { key: 'title', label: 'ใบเสนอราคา' }, { key: 'customer.name', label: 'ลูกค้า' }, { key: 'status', label: 'สถานะ' }, { key: 'total', label: 'ยอดรวม' }]" />
        <UButton v-if="canWrite" color="primary" icon="solar:add-linear" @click="openCreate">
          {{ t("quotations.create") }}
        </UButton>
      </template>
    </PageHeader>

    <PageKpis page="quotations" />

    <UAlert
      v-if="!canWrite"
      :title="t('quotations.noWritePermission')"
      color="warning"
      variant="subtle"
      icon="solar:shield-warning-linear"
    />

    <!-- Toolbar -->
    <div class="flex flex-wrap items-center gap-2">
      <UInput
        v-model="searchInput"
        :placeholder="t('quotations.searchPlaceholder')"
        icon="solar:magnifier-linear"
        class="w-full sm:w-64"
      />
      <USelect
        v-model="projectFilter"
        :items="projectFilterOptions"
        :placeholder="t('quotations.selectProject')"
        class="w-full sm:w-52"
      />
      <USelect
        v-if="canReadCustomers"
        v-model="customerFilter"
        :items="customerFilterOptions"
        :placeholder="t('quotations.selectCustomer')"
        class="w-full sm:w-48"
      />
      <USelect
        v-model="statusFilter"
        :items="statusFilterOptions"
        :placeholder="t('quotations.selectStatus')"
        class="w-full sm:w-40"
      />
      <DateRangeFilter v-model:from="from" v-model:to="to" label="วันที่ออก" @change="page = 1" />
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
        {{ t("quotations.create") }}
      </UButton>
    </EmptyState>

    <div v-else-if="data">
      <!-- Desktop table (≥640px) -->
      <div class="hidden overflow-hidden panel sm:block">
      <div class="overflow-x-auto">
        <table class="w-full text-sm">
          <thead>
            <tr class="border-b border-default bg-muted text-left text-xs text-muted">
              <th class="px-4 py-3 font-medium">{{ t("quotations.number") }}</th>
              <th class="px-4 py-3 font-medium">{{ t("quotations.docTitle") }}</th>
              <th class="px-4 py-3 font-medium">{{ t("quotations.customer") }}</th>
              <th class="px-4 py-3 font-medium">{{ t("quotations.project") }}</th>
              <th class="px-4 py-3 text-right font-medium">{{ t("quotations.total") }}</th>
              <th class="px-4 py-3 font-medium">{{ t("quotations.validUntil") }}</th>
              <th class="px-4 py-3 font-medium">{{ t("common.status") }}</th>
              <th class="px-4 py-3 text-right font-medium">{{ t("common.actions") }}</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-default">
            <tr v-for="item in data.items" :key="item.id" class="transition-colors hover:bg-muted/50">
              <td class="px-4 py-3">
                <button
                  type="button"
                  class="font-mono text-xs font-medium text-default underline-offset-2 hover:text-primary hover:underline"
                  @click="openDetail(item)"
                >
                  {{ item.number }}
                </button>
              </td>
              <td class="px-4 py-3 font-medium text-default">{{ item.title }}</td>
              <td class="px-4 py-3 text-toned">{{ item.customer?.name ?? "—" }}</td>
              <td class="px-4 py-3 text-toned">{{ item.project?.name ?? "—" }}</td>
              <td class="px-4 py-3 text-right font-semibold text-default tabular-nums">
                {{ formatMoney(item.total) }}
              </td>
              <td class="px-4 py-3 text-toned tabular-nums sm:whitespace-nowrap">{{ formatDate(item.validUntil) }}</td>
              <td class="px-4 py-3">
                <StatusBadge :status="item.status" kind="quotation" />
              </td>
              <td class="px-4 py-3 text-right">
                <UDropdownMenu :items="moreMenuItems(item)">
                  <UButton
                    variant="ghost"
                    color="neutral"
                    size="sm"
                    icon="solar:menu-dots-linear"
                    :aria-label="t('common.more')"
                    :title="t('common.more')"
                  />
                </UDropdownMenu>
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
          v-for="item in data.items"
          :key="item.id"
          class="panel p-4"
        >
          <div class="flex items-start justify-between gap-3">
            <div class="min-w-0">
              <button
                type="button"
                class="block w-full truncate text-left font-medium text-default"
                @click="openDetail(item)"
              >
                {{ item.title }}
              </button>
              <p class="mt-0.5 truncate font-mono text-xs text-muted">{{ item.number }}</p>
            </div>
            <StatusBadge :status="item.status" kind="quotation" class="shrink-0" />
          </div>
          <div class="mt-3 flex items-center justify-between gap-2">
            <p class="min-w-0 truncate text-xs text-muted">{{ item.customer?.name ?? "—" }}</p>
            <p class="shrink-0 text-sm font-semibold text-default tabular-nums">
              {{ formatMoney(item.total) }}
            </p>
          </div>
        </div>
        <div class="px-1 pt-1">
          <PaginationBar v-model:page="page" :page-size="PAGE_SIZE" :total="data.total" />
        </div>
      </div>
    </div>

    <!-- ── Create / edit modal ───────────────────────────── -->
    <UModal
      v-model:open="modalOpen"
      :title="editingId ? t('quotations.edit') : t('quotations.create')"
    >
      <template #body>
        <UForm :state="form" :schema="schema" class="space-y-4" @submit="onSubmit">
          <UAlert v-if="formError" :title="formError" color="error" variant="subtle" icon="solar:danger-triangle-linear" />
          <UAlert
            v-if="editingId"
            :title="t('quotations.draftOnly')"
            color="info"
            variant="subtle"
            icon="solar:info-circle-linear"
          />

          <div class="grid gap-4 sm:grid-cols-2">
            <UFormField :label="t('quotations.number')" name="number" required>
              <UInput v-model="form.number" class="w-full" placeholder="QT-2026-0001" />
            </UFormField>
            <UFormField :label="t('quotations.docTitle')" name="title" required>
              <UInput v-model="form.title" class="w-full" />
            </UFormField>
          </div>

          <div class="grid gap-4 sm:grid-cols-2">
            <UFormField :label="t('quotations.customer')" name="customerId" required>
              <USelect
                v-model="form.customerId"
                :items="customerOptions"
                :placeholder="t('quotations.selectCustomer')"
                class="w-full"
              />
            </UFormField>
            <UFormField :label="t('quotations.project')" name="projectId">
              <USelect
                v-model="form.projectId"
                :items="[{ label: '—', value: 'ALL' }, ...projectOptions]"
                :placeholder="t('quotations.selectProject')"
                class="w-full"
              />
            </UFormField>
          </div>

          <div class="grid gap-4 sm:grid-cols-2">
            <UFormField :label="t('quotations.validUntil')" name="validUntil">
              <DateField v-model="form.validUntil" />
            </UFormField>
            <UFormField label="การจัดส่ง" name="shippingMethod">
              <UInput v-model="form.shippingMethod" maxlength="120" placeholder="เช่น ขนส่งโดยบริษัท" class="w-full" />
            </UFormField>
          </div>

          <!-- Items row editor -->
          <div>
            <div class="mb-2 flex items-center justify-between gap-2">
              <p class="text-sm font-medium text-default">{{ t("quotations.items") }}</p>
              <UButton
                variant="outline"
                color="neutral"
                size="sm"
                icon="solar:add-linear"
                @click="addItemRow"
              >
                {{ t("quotations.addItem") }}
              </UButton>
            </div>

            <p
              v-if="form.items.length === 0"
              class="rounded-xl border border-dashed border-default px-4 py-6 text-center text-sm text-muted"
            >
              {{ t("quotations.noItems") }}
            </p>

            <div v-else class="space-y-2">
              <fieldset v-for="(row, i) in form.items" :key="i" class="rounded-xl border border-default p-3">
                <legend class="sr-only">รายการที่ {{ i + 1 }}</legend>
                <div class="flex items-start gap-2">
                  <span class="pt-2 text-sm text-muted tabular-nums">{{ i + 1 }}.</span>
                  <div class="min-w-0 flex-1 space-y-2">
                    <UInput v-model="row.description" :placeholder="t('quotations.description')" :aria-label="t('quotations.description')" class="w-full" />
                    <UInput v-model="row.detail" placeholder="รายละเอียดเพิ่มเติม (ไม่บังคับ)" aria-label="รายละเอียดเพิ่มเติม" maxlength="300" class="w-full" />
                    <div class="grid grid-cols-2 gap-2 sm:grid-cols-4">
                      <UFormField :label="t('common.qty')"><NumberInput v-model="row.quantity" inputmode="numeric" min="0" step="1" class="w-full" /></UFormField>
                      <UFormField :label="t('quotations.unitPrice')"><NumberInput v-model="row.unitPrice" inputmode="decimal" min="0" step="0.01" class="w-full" /></UFormField>
                      <UFormField label="ส่วนลด %"><NumberInput v-model="row.discountPercent" inputmode="decimal" min="0" max="100" step="0.5" class="w-full" /></UFormField>
                      <div class="self-end pb-2 text-right text-sm font-semibold tabular-nums">{{ formatMoney((amounts.lines[i] ?? 0) / 100) }}</div>
                    </div>
                  </div>
                  <UButton variant="ghost" color="error" icon="solar:trash-bin-minimalistic-linear" :aria-label="t('quotations.removeItem')" @click="removeItemRow(i)" />
                </div>
              </fieldset>
            </div>

            <div class="mt-3 grid gap-4 rounded-xl bg-muted p-4 sm:grid-cols-2">
              <div class="grid grid-cols-2 gap-3 self-start">
                <UFormField label="ส่วนลดเพิ่มเติม (บาท)"><NumberInput v-model="form.discount" inputmode="decimal" min="0" step="0.01" class="w-full" /></UFormField>
                <UFormField label="ค่าจัดส่ง (บาท)"><NumberInput v-model="form.shippingFee" inputmode="decimal" min="0" step="0.01" class="w-full" /></UFormField>
                <UFormField label="มัดจำประกัน (%)"><NumberInput v-model="form.depositPercent" inputmode="numeric" min="0" max="100" step="1" class="w-full" /></UFormField>
              </div>
              <dl class="space-y-1 text-sm">
                <div v-for="line in summary" :key="line.label" class="flex justify-between gap-3"><dt class="text-muted">{{ line.label }}</dt><dd class="tabular-nums">{{ formatMoney(line.value / 100) }}</dd></div>
                <div class="flex items-baseline justify-between gap-3 border-t border-default pt-2"><dt class="font-semibold">ยอดสุทธิ</dt><dd class="text-xl font-bold text-primary tabular-nums">{{ formatMoney(amounts.net / 100) }}</dd></div>
              </dl>
            </div>
          </div>

          <UFormField :label="t('quotations.notes')" name="notes">
            <UTextarea v-model="form.notes" :rows="2" class="w-full" />
          </UFormField>

          <div class="flex justify-end gap-2">
            <UButton variant="outline" color="neutral" @click="modalOpen = false">
              {{ t("common.cancel") }}
            </UButton>
            <UButton type="submit" color="primary" :loading="saving">
              {{ t("common.save") }}
            </UButton>
          </div>
        </UForm>
      </template>
    </UModal>

    <!-- ── Detail modal ──────────────────────────────────── -->
    <UModal v-model:open="detailOpen" :title="t('quotations.detail')">
      <template #body>
        <div v-if="detailPending" class="space-y-3">
          <USkeleton class="h-6 w-1/2 rounded-xl" />
          <USkeleton class="h-32 w-full rounded-xl" />
        </div>
        <div v-else-if="detail" class="space-y-4">
          <div class="flex items-center justify-between gap-3">
            <div class="min-w-0">
              <p class="truncate text-base font-semibold text-default">{{ detail.title }}</p>
              <p class="font-mono text-xs text-muted">{{ detail.number }}</p>
            </div>
            <StatusBadge :status="detail.status" kind="quotation" />
          </div>

          <dl class="grid gap-x-6 gap-y-3 sm:grid-cols-2">
            <div>
              <dt class="text-xs uppercase tracking-wider text-muted">{{ t("quotations.customer") }}</dt>
              <dd class="mt-0.5 text-sm font-medium text-default">{{ detail.customer?.name ?? "—" }}</dd>
            </div>
            <div>
              <dt class="text-xs uppercase tracking-wider text-muted">{{ t("quotations.project") }}</dt>
              <dd class="mt-0.5 text-sm font-medium text-default">{{ detail.project?.name ?? "—" }}</dd>
            </div>
            <div>
              <dt class="text-xs uppercase tracking-wider text-muted">{{ t("quotations.total") }}</dt>
              <dd class="mt-0.5 text-sm font-semibold text-default tabular-nums">{{ formatMoney(detail.total) }}</dd>
            </div>
            <div>
              <dt class="text-xs uppercase tracking-wider text-muted">{{ t("quotations.validUntil") }}</dt>
              <dd class="mt-0.5 text-sm font-medium text-default tabular-nums">{{ formatDate(detail.validUntil) }}</dd>
            </div>
          </dl>

          <div v-if="detailItemsKind === 'table'">
            <p class="mb-1 text-xs uppercase tracking-wider text-muted">{{ t("quotations.items") }}</p>
            <div class="overflow-x-auto rounded-xl border border-default">
              <table class="w-full text-sm">
                <thead>
                  <tr class="border-b border-default bg-muted/40 text-left text-[11px] uppercase tracking-wider text-muted">
                    <th class="px-3 py-2 font-medium">#</th>
                    <th class="px-3 py-2 font-medium">{{ t("quotations.description") }}</th>
                    <th class="px-3 py-2 text-right font-medium">{{ t("common.qty") }}</th>
                    <th class="px-3 py-2 text-right font-medium">{{ t("quotations.unitPrice") }}</th>
                    <th class="px-3 py-2 text-right font-medium">{{ t("quotations.lineTotal") }}</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-default">
                  <tr v-for="(row, i) in detailRows" :key="i">
                    <td class="px-3 py-2 text-muted tabular-nums">{{ i + 1 }}</td>
                    <td class="px-3 py-2 text-default">{{ row.description || "—" }}</td>
                    <td class="px-3 py-2 text-right text-toned tabular-nums">{{ row.quantity || "—" }}</td>
                    <td class="px-3 py-2 text-right text-toned tabular-nums">
                      {{ row.unitPrice === "" ? "—" : formatMoney(Number(row.unitPrice)) }}
                    </td>
                    <td class="px-3 py-2 text-right font-medium text-default tabular-nums">
                      {{ formatMoney(rowTotal(row)) }}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          <div v-else-if="detailItemsKind === 'json'">
            <p class="mb-1 text-xs uppercase tracking-wider text-muted">{{ t("quotations.items") }}</p>
            <pre class="max-h-48 overflow-auto rounded-xl border border-default bg-muted/40 p-3 text-xs text-toned">{{ detailItemsJson }}</pre>
          </div>

          <div v-if="detail.notes">
            <p class="mb-1 text-xs uppercase tracking-wider text-muted">{{ t("quotations.notes") }}</p>
            <p class="text-sm text-toned">{{ detail.notes }}</p>
          </div>

          <!-- Status transitions + edit -->
          <div
            v-if="canWrite && (transitions.length || detail.status === 'DRAFT')"
            class="flex flex-wrap justify-end gap-2 border-t border-default pt-4"
          >
            <UButton
              v-if="detail.status === 'DRAFT'"
              variant="outline"
              color="neutral"
              icon="solar:pen-linear"
              @click="editFromDetail"
            >
              {{ t("common.edit") }}
            </UButton>
            <UButton
              v-for="tr in transitions"
              :key="tr.value"
              :color="tr.color"
              :icon="tr.icon"
              :loading="transitioning"
              @click="changeStatus(tr.value)"
            >
              {{ tr.label }}
            </UButton>
          </div>
        </div>
      </template>
    </UModal>
  </div>
</template>

<script setup lang="ts">
import { isCleanText, quotationAmounts, VAT_PERCENT } from "@rentflow/shared";
import { z } from "zod";
import type { DropdownMenuItem } from "@nuxt/ui";
import type { Customer, Paginated, Project, Quotation } from "~/types/api";

const { t } = useI18n();
const { can } = useCan();
const { formatMoney, formatDate } = useFormat();
const api = useApi();
const toast = useToast();

const PAGE_SIZE = 20;
const canWrite = computed(() => can("rentals", "write"));
const canReadCustomers = computed(() => can("customers", "read"));

const errorMessage = (err: unknown): string => {
  const d = (err as { data?: { message?: string | string[] } })?.data;
  const message = Array.isArray(d?.message) ? d.message[0] : d?.message;
  return message || t("common.error");
};

// ── Filters ───────────────────────────────────────────────────
const page = ref(1);
const searchInput = ref("");
const search = ref("");
const projectFilter = ref("ALL");
const customerFilter = ref("ALL");
const statusFilter = ref("ALL");

let searchTimer: ReturnType<typeof setTimeout> | undefined;
watch(searchInput, (value) => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => {
    search.value = value.trim();
    page.value = 1;
  }, 300);
});

const from = ref("");
const to = ref("");
const query = computed(() => ({
  from: from.value || undefined,
  to: to.value || undefined,
  page: page.value,
  pageSize: PAGE_SIZE,
  projectId: projectFilter.value === "ALL" ? undefined : projectFilter.value,
  customerId: customerFilter.value === "ALL" ? undefined : customerFilter.value,
  status: statusFilter.value === "ALL" ? undefined : statusFilter.value,
  search: search.value || undefined,
}));

const { data, pending, error, refresh } = await useFetch<Paginated<Quotation>>(
  "/api/proxy/rentals/quotations",
  { query },
);

watch([projectFilter, customerFilter, statusFilter], () => {
  page.value = 1;
});

// ── Dropdown data ─────────────────────────────────────────────
const { data: projectData } = await useFetch<Paginated<Project>>(
  "/api/proxy/projects",
  { query: { pageSize: 100 } },
);
const projectOptions = computed(() =>
  (projectData.value?.items ?? []).map((p) => ({
    label: `${p.code} — ${p.name}`,
    value: p.id,
  })),
);

// Customers drive the required customer picker; only roles that may read
// customers can list them (avoids a 403 for other roles).
const { data: customerData } = await useFetch<Paginated<Customer>>(
  "/api/proxy/customers",
  { query: { pageSize: 100 }, enabled: canReadCustomers },
);
const customerOptions = computed(() =>
  (customerData.value?.items ?? []).map((c) => ({ label: c.name, value: c.id })),
);

const statusOptions = ["DRAFT", "SENT", "ACCEPTED", "REJECTED", "EXPIRED"].map(
  (s) => ({ label: t(`quotationStatus.${s}`), value: s }),
);

const projectFilterOptions = computed(() => [
  { label: t("common.allProjects"), value: "ALL" },
  ...projectOptions.value,
]);
const customerFilterOptions = computed(() => [
  { label: t("common.allCustomers"), value: "ALL" },
  ...customerOptions.value,
]);
const statusFilterOptions = computed(() => [
  { label: t("quotations.allStatuses"), value: "ALL" },
  ...statusOptions,
]);

const hasActiveFilters = computed(
  () =>
    from.value !== "" || search.value !== "" ||
    projectFilter.value !== "ALL" ||
    customerFilter.value !== "ALL" ||
    statusFilter.value !== "ALL",
);

const clearFilters = () => {
  from.value = "";
  to.value = "";
  searchInput.value = "";
  search.value = "";
  projectFilter.value = "ALL";
  customerFilter.value = "ALL";
  statusFilter.value = "ALL";
  page.value = 1;
};

// ── Create / edit modal ───────────────────────────────────────
const modalOpen = ref(false);
const editingId = ref<string | null>(null);

/** One row of the quotation items editor. Numbers stay strings for inputs. */
interface ItemRow {
  description: string;
  detail: string;
  quantity: string;
  unitPrice: string;
  discountPercent: string;
}

/**
 * Leniently parse stored quotation items (free-form JSON) into editor rows.
 * Mirrors the field aliases accepted by the PDF renderer.
 */
const parseItemsToRows = (value: unknown): ItemRow[] => {
  if (!Array.isArray(value)) return [];
  const rows: ItemRow[] = [];
  for (const raw of value) {
    if (raw == null || typeof raw !== "object") continue;
    const o = raw as Record<string, unknown>;
    const description = o.description ?? o.name ?? o.item ?? o.title;
    const quantity = o.qty ?? o.quantity;
    const unitPrice = o.unitPrice ?? o.price ?? o.rate;
    rows.push({
      description: description != null ? String(description) : "",
      detail: typeof o.detail === "string" ? o.detail : "",
      discountPercent: Number(o.discountPercent) ? String(o.discountPercent) : "",
      quantity:
        quantity != null && Number.isFinite(Number(quantity)) ? String(quantity) : "",
      unitPrice:
        unitPrice != null && Number.isFinite(Number(unitPrice)) ? String(unitPrice) : "",
    });
  }
  return rows;
};

const rowTotal = (row: ItemRow): number => {
  const qty = Number(row.quantity);
  const price = Number(row.unitPrice);
  if (!Number.isFinite(qty) || !Number.isFinite(price)) return 0;
  return Math.round(qty * price * (100 - (Number(row.discountPercent) || 0))) / 100;
};

const emptyForm = () => ({
  number: "",
  title: "",
  customerId: "",
  projectId: "ALL",
  validUntil: "",
  items: [] as ItemRow[],
  discount: "",
  shippingFee: "",
  depositPercent: "",
  shippingMethod: "",
  notes: "",
});
const form = reactive(emptyForm());

const schema = z.object({
  number: z.string().min(1, t("validation.number")),
  title: z.string().min(1, t("validation.title")).refine(isCleanText, t("validation.badWords")),
  customerId: z.string().min(1, t("validation.customerId")),
});

/** Same calculation as the API and the PDF. */
const amounts = computed(() => quotationAmounts(
  form.items.map((row) => ({ quantity: Number(row.quantity) || 0, unitPrice: Number(row.unitPrice) || 0, discountPercent: Number(row.discountPercent) || 0 })),
  { discount: Number(form.discount) || 0, shippingFee: Number(form.shippingFee) || 0, depositPercent: Number(form.depositPercent) || 0 },
));
const summary = computed(() => [
  { label: "รวมเป็นเงิน", value: amounts.value.regular },
  { label: "ส่วนลด", value: amounts.value.price - amounts.value.regular - amounts.value.extraDiscount },
  { label: "ค่าจัดส่ง", value: amounts.value.shipping },
  { label: "ยอดรวม (รวม VAT แล้ว)", value: amounts.value.withVat },
  { label: `VAT ${VAT_PERCENT}% ที่รวมอยู่`, value: amounts.value.vat },
  { label: "มัดจำประกันสินค้า", value: amounts.value.deposit },
]);

const addItemRow = () => {
  form.items.push({ description: "", detail: "", quantity: "1", unitPrice: "", discountPercent: "" });
};

const removeItemRow = (index: number) => {
  form.items.splice(index, 1);
};

const saving = ref(false);
const formError = ref("");

const openCreate = () => {
  editingId.value = null;
  Object.assign(form, emptyForm());
  formError.value = "";
  modalOpen.value = true;
};

const openEdit = (q: Quotation) => {
  editingId.value = q.id;
  Object.assign(form, {
    number: q.number,
    title: q.title,
    customerId: q.customerId,
    projectId: q.projectId ?? "ALL",
    validUntil: q.validUntil ? q.validUntil.slice(0, 10) : "",
    items: parseItemsToRows(q.items),
    discount: Number(q.discount) ? String(q.discount) : "",
    shippingFee: Number(q.shippingFee) ? String(q.shippingFee) : "",
    depositPercent: q.depositPercent ? String(q.depositPercent) : "",
    shippingMethod: q.shippingMethod ?? "",
    notes: q.notes ?? "",
  });
  formError.value = "";
  modalOpen.value = true;
};

// When a project is picked (create mode), auto-fill its customer so the
// API's "customer must match the project" rule is satisfied.
watch(
  () => form.projectId,
  (pid) => {
    if (editingId.value) return;
    if (pid && pid !== "ALL") {
      const proj = projectData.value?.items.find((p) => p.id === pid);
      if (proj?.customer?.id) form.customerId = proj.customer.id;
    }
  },
);

const onSubmit = async () => {
  formError.value = "";

  // Validate rows and build the items payload (skip fully empty rows).
  const items: { description: string; detail: string; quantity: number; unitPrice: number; discountPercent: number }[] = [];
  for (const row of form.items) {
    const hasContent =
      row.description.trim() !== "" ||
      String(row.quantity).trim() !== "" ||
      String(row.unitPrice).trim() !== "";
    if (!hasContent) continue;
    const qty = String(row.quantity).trim() === "" ? 0 : Number(row.quantity);
    const price = String(row.unitPrice).trim() === "" ? 0 : Number(row.unitPrice);
    const discountPercent = Number(row.discountPercent || 0);
    if (
      !Number.isFinite(qty) ||
      qty < 0 ||
      !Number.isFinite(price) ||
      price < 0 ||
      !(discountPercent >= 0 && discountPercent <= 100)
    ) {
      formError.value = t("quotations.itemsRowInvalid");
      return;
    }
    items.push({ description: row.description.trim(), detail: row.detail.trim(), quantity: qty, unitPrice: price, discountPercent });
  }

  if (amounts.value.extraDiscount > amounts.value.price) {
    formError.value = "ส่วนลดเพิ่มเติมมากกว่าราคาสินค้า";
    return;
  }

  saving.value = true;
  try {
    const body: Record<string, unknown> = {
      number: form.number.trim(),
      title: form.title.trim(),
      customerId: form.customerId,
      total: amounts.value.withVat / 100,
      items,
      discount: Number(form.discount) || 0,
      shippingFee: Number(form.shippingFee) || 0,
      depositPercent: Number(form.depositPercent) || 0,
      shippingMethod: form.shippingMethod.trim() || null,
    };
    if (form.projectId && form.projectId !== "ALL") body.projectId = form.projectId;
    if (form.validUntil) body.validUntil = form.validUntil;
    if (form.notes.trim()) body.notes = form.notes.trim();

    if (editingId.value) {
      await api.updateQuotation(editingId.value, body);
    } else {
      await api.createQuotation(body);
    }
    toast.add({
      title: t("quotations.saved"),
      color: "success",
      icon: "solar:check-circle-linear",
    });
    modalOpen.value = false;
    await refresh();
  } catch (err) {
    formError.value = errorMessage(err);
  } finally {
    saving.value = false;
  }
};

// ── Detail modal + status transitions ─────────────────────────
const detailOpen = ref(false);
const detail = ref<Quotation | null>(null);
const detailPending = ref(false);
const transitioning = ref(false);

const downloadPdf = (id: string) => {
  const link = document.createElement("a");
  link.href = `/api/proxy/rentals/quotations/${id}/pdf`;
  link.download = "";
  document.body.append(link);
  link.click();
  link.remove();
};

/** Secondary actions for the "more" menu (view is the number link itself). */
const moreMenuItems = (q: Quotation): DropdownMenuItem[][] => {
  const items: DropdownMenuItem[] = [
    {
      label: t("common.downloadPdf"),
      icon: "solar:download-linear",
      onSelect: () => downloadPdf(q.id),
    },
  ];
  if (canWrite.value && q.status === "DRAFT") {
    items.push({
      label: t("common.edit"),
      icon: "solar:pen-linear",
      onSelect: () => openEdit(q),
    });
  }
  return [items];
};

const openDetail = async (q: Pick<Quotation, "id">) => {
  detailOpen.value = true;
  detail.value = null;
  detailPending.value = true;
  try {
    detail.value = await api.quotation(q.id);
  } catch (err) {
    toast.add({
      title: errorMessage(err),
      color: "error",
      icon: "solar:danger-triangle-linear",
    });
    detailOpen.value = false;
  } finally {
    detailPending.value = false;
  }
};

const detailRows = computed(() =>
  detail.value ? parseItemsToRows(detail.value.items) : [],
);

/** How to render stored items: table when rows parsed, raw JSON otherwise. */
const detailItemsKind = computed<"table" | "json" | "none">(() => {
  const items = detail.value?.items;
  if (items == null) return "none";
  if (Array.isArray(items)) {
    return parseItemsToRows(items).length > 0 ? "table" : "none";
  }
  return "json";
});

const detailItemsJson = computed(() =>
  detail.value?.items != null ? JSON.stringify(detail.value.items, null, 2) : "",
);

interface Transition {
  label: string;
  value: string;
  icon: string;
  color: "primary" | "success" | "error" | "neutral";
}

const transitions = computed<Transition[]>(() => {
  const s = detail.value?.status;
  if (s === "DRAFT") {
    return [
      { label: t("quotations.send"), value: "SENT", icon: "solar:airplane-linear", color: "primary" },
    ];
  }
  if (s === "SENT") {
    return [
      { label: t("quotations.accept"), value: "ACCEPTED", icon: "solar:check-circle-linear", color: "success" },
      { label: t("quotations.reject"), value: "REJECTED", icon: "solar:close-circle-linear", color: "error" },
      { label: t("quotations.expire"), value: "EXPIRED", icon: "solar:clock-circle-linear", color: "neutral" },
    ];
  }
  return [];
});

const changeStatus = async (status: string) => {
  if (!detail.value) return;
  transitioning.value = true;
  try {
    await api.updateQuotation(detail.value.id, { status });
    toast.add({
      title: t("quotations.saved"),
      color: "success",
      icon: "solar:check-circle-linear",
    });
    detailOpen.value = false;
    await refresh();
  } catch (err) {
    toast.add({
      title: errorMessage(err),
      color: "error",
      icon: "solar:danger-triangle-linear",
    });
  } finally {
    transitioning.value = false;
  }
};

const editFromDetail = () => {
  if (!detail.value) return;
  const q = detail.value;
  detailOpen.value = false;
  openEdit(q);
};

// Links from customer and project pages: ?open=<id> shows one, ?create=1&customerId=<id> starts a new one.
const route = useRoute();
onMounted(() => {
  const { open, create, customerId } = route.query;
  if (typeof open === "string") void openDetail({ id: open });
  else if (create && canWrite.value) {
    openCreate();
    if (typeof customerId === "string") form.customerId = customerId;
  }
});
</script>
