<template>
  <div class="space-y-5">
    <PageHeader :title="t('contracts.title')" :subtitle="t('contracts.subtitle')">
      <template #actions>
        <ExportCsvButton endpoint="rentals/contracts" filename="contracts" :filters="query" :fields="[{ key: 'number', label: 'เลขที่' }, { key: 'title', label: 'สัญญา' }, { key: 'project.name', label: 'โปรเจกต์' }, { key: 'status', label: 'สถานะ' }, { key: 'total', label: 'ยอดรวม' }]" />
        <UButton v-if="canWrite" color="primary" icon="solar:add-linear" @click="openCreate">
          {{ t("contracts.create") }}
        </UButton>
      </template>
    </PageHeader>

    <PageKpis page="contracts" />

    <UAlert
      v-if="!canWrite"
      :title="t('contracts.noWritePermission')"
      color="warning"
      variant="subtle"
      icon="solar:shield-warning-linear"
    />

    <!-- Toolbar -->
    <div class="flex flex-wrap items-center gap-2">
      <UInput
        v-model="searchInput"
        :placeholder="t('contracts.searchPlaceholder')"
        icon="solar:magnifier-linear"
        class="w-full sm:w-64"
      />
      <USelect
        v-model="projectFilter"
        :items="projectFilterOptions"
        :placeholder="t('contracts.selectProject')"
        class="w-full sm:w-52"
      />
      <USelect
        v-model="statusFilter"
        :items="statusFilterOptions"
        :placeholder="t('contracts.selectStatus')"
        class="w-full sm:w-40"
      />
      <DateRangeFilter v-model:from="from" v-model:to="to" label="ช่วงสัญญา" @change="page = 1" />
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
        {{ t("contracts.create") }}
      </UButton>
    </EmptyState>

    <div v-else-if="data">
      <!-- Desktop table (≥640px) -->
      <div class="hidden overflow-hidden panel sm:block">
      <div class="overflow-x-auto">
        <table class="w-full text-sm">
          <thead>
            <tr class="border-b border-default bg-muted text-left text-xs text-muted">
              <th class="px-4 py-3 font-medium">{{ t("contracts.number") }}</th>
              <th class="px-4 py-3 font-medium">{{ t("contracts.docTitle") }}</th>
              <th class="px-4 py-3 font-medium">{{ t("contracts.project") }}</th>
              <th class="px-4 py-3 text-right font-medium">{{ t("contracts.total") }}</th>
              <th class="px-4 py-3 font-medium">{{ t("rentals.period") }}</th>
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
              <td class="px-4 py-3 text-toned">
                {{ item.project?.name ?? "—" }}
                <span class="ml-1 font-mono text-xs text-muted">{{ item.project?.code }}</span>
              </td>
              <td class="px-4 py-3 text-right font-semibold text-default tabular-nums">
                {{ formatMoney(item.total) }}
              </td>
              <td class="px-4 py-3 text-toned tabular-nums sm:whitespace-nowrap">
                {{ formatDate(item.startDate) }} – {{ formatDate(item.endDate) }}
              </td>
              <td class="px-4 py-3">
                <StatusBadge :status="item.status" kind="contract" />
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
            <StatusBadge :status="item.status" kind="contract" class="shrink-0" />
          </div>
          <div class="mt-3 flex items-center justify-between gap-2">
            <p class="min-w-0 truncate text-xs text-muted">
              {{ item.project?.name ?? "—" }} · {{ formatDate(item.startDate) }} – {{ formatDate(item.endDate) }}
            </p>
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
      :title="editingId ? t('contracts.edit') : t('contracts.create')"
    >
      <template #body>
        <UForm :state="form" :schema="schema" class="space-y-4" @submit="onSubmit">
          <UAlert v-if="formError" :title="formError" color="error" variant="subtle" icon="solar:danger-triangle-linear" />
          <UAlert
            v-if="editingId"
            :title="t('contracts.draftOnly')"
            color="info"
            variant="subtle"
            icon="solar:info-circle-linear"
          />

          <div class="grid gap-4 sm:grid-cols-2">
            <UFormField :label="t('contracts.number')" name="number" required>
              <UInput v-model="form.number" class="w-full" placeholder="CT-2026-0001" />
            </UFormField>
            <UFormField :label="t('contracts.docTitle')" name="title" required>
              <UInput v-model="form.title" class="w-full" />
            </UFormField>
          </div>

          <UFormField :label="t('contracts.project')" name="projectId" required>
            <USelect
              v-model="form.projectId"
              :items="projectOptions"
              :placeholder="t('contracts.selectProject')"
              class="w-full"
            />
          </UFormField>

          <div class="grid gap-4 sm:grid-cols-2">
            <UFormField :label="t('contracts.total')" name="total" required :hint="t('common.thb')">
              <NumberInput v-model="form.total" min="0" step="0.01" class="w-full" />
            </UFormField>
            <UFormField :label="t('contracts.fileUrl')" name="fileUrl">
              <UInput v-model="form.fileUrl" type="url" class="w-full" placeholder="https://…" />
            </UFormField>
          </div>

          <div class="grid gap-4 sm:grid-cols-2">
            <UFormField label="เงินมัดจำ"><NumberInput v-model="form.deposit" min="0" step="0.01" class="w-full" /></UFormField>
            <UFormField label="เงินประกัน"><NumberInput v-model="form.securityDeposit" min="0" step="0.01" class="w-full" /></UFormField>
          </div>
          <div class="grid gap-4 sm:grid-cols-2">
            <UFormField :label="t('contracts.startDate')" name="startDate" required>
              <DateField v-model="form.startDate" />
            </UFormField>
            <UFormField :label="t('contracts.endDate')" name="endDate" required>
              <DateField v-model="form.endDate" />
            </UFormField>
          </div>

          <UFormField :label="t('contracts.terms')" name="terms">
            <UTextarea v-model="form.terms" :rows="3" class="w-full" />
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
    <UModal v-model:open="detailOpen" :title="t('contracts.detail')">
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
            <StatusBadge :status="detail.status" kind="contract" />
          </div>

          <dl class="grid gap-x-6 gap-y-3 sm:grid-cols-2">
            <div>
              <dt class="text-xs uppercase tracking-wider text-muted">{{ t("contracts.project") }}</dt>
              <dd class="mt-0.5 text-sm font-medium text-default">
                {{ detail.project?.name ?? "—" }}
                <span class="ml-1 font-mono text-xs text-muted">{{ detail.project?.code }}</span>
              </dd>
            </div>
            <div>
              <dt class="text-xs uppercase tracking-wider text-muted">{{ t("contracts.total") }}</dt>
              <dd class="mt-0.5 text-sm font-semibold text-default tabular-nums">{{ formatMoney(detail.total) }}</dd>
            </div>
            <div>
              <dt class="text-xs uppercase tracking-wider text-muted">{{ t("contracts.startDate") }}</dt>
              <dd class="mt-0.5 text-sm font-medium text-default tabular-nums">{{ formatDate(detail.startDate) }}</dd>
            </div>
            <div>
              <dt class="text-xs uppercase tracking-wider text-muted">{{ t("contracts.endDate") }}</dt>
              <dd class="mt-0.5 text-sm font-medium text-default tabular-nums">{{ formatDate(detail.endDate) }}</dd>
            </div>
          </dl>

          <div class="flex flex-wrap gap-6 text-sm">
            <p>เงินมัดจำ {{ formatMoney(detail.deposit ?? 0) }}</p>
            <p>เงินประกัน {{ formatMoney(detail.securityDeposit ?? 0) }}</p>
          </div>
          <p v-if="detail.acceptedAt" class="text-sm">ผู้ยอมรับสัญญา {{ detail.acceptedBy }} · {{ formatDate(detail.acceptedAt) }}</p>
          <form v-else-if="canRecordAcceptance && detail.status === 'ACTIVE'" class="space-y-2" @submit.prevent="recordAcceptance">
            <UAlert v-if="acceptError" color="error" :title="acceptError" />
            <UFormField label="ชื่อผู้ยอมรับสัญญา"><UInput v-model="acceptedBy" maxlength="160" required /></UFormField>
            <UButton type="submit" size="sm" variant="soft" :loading="accepting">บันทึกการยอมรับที่ได้รับ</UButton>
          </form>
          <div v-if="detail.terms">
            <p class="mb-1 text-xs uppercase tracking-wider text-muted">{{ t("contracts.terms") }}</p>
            <p class="whitespace-pre-wrap text-sm text-toned">{{ detail.terms }}</p>
          </div>

          <div v-if="detail.fileUrl && /^https?:\/\//i.test(detail.fileUrl)">
            <p class="mb-1 text-xs uppercase tracking-wider text-muted">{{ t("contracts.fileUrl") }}</p>
            <a
              :href="detail.fileUrl"
              target="_blank"
              rel="noopener noreferrer"
              class="text-sm font-medium text-primary underline"
            >
              {{ detail.fileUrl }}
            </a>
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
import { isCleanText } from "@rentflow/shared";
import { z } from "zod";
import type { DropdownMenuItem } from "@nuxt/ui";
import type { Paginated, Project, RentalContract } from "~/types/api";

const { t } = useI18n();
const { can } = useCan();
const { user } = useAuth();
const { formatMoney, formatDate } = useFormat();
const api = useApi();
const toast = useToast();

const PAGE_SIZE = 20;
const canWrite = computed(() => can("rentals", "write"));

const errorMessage = (err: unknown): string => {
  const d = (err as { data?: { message?: string | string[] } })?.data;
  const message = Array.isArray(d?.message) ? d.message[0] : d?.message;
  return message || t("common.error");
};

// ── Filters ───────────────────────────────────────────────────
const page = ref(1);
const route = useRoute();
const searchInput = ref(typeof route.query.q === "string" ? route.query.q : "");
const search = ref(searchInput.value);
watch(() => route.query.q, (value) => { searchInput.value = typeof value === "string" ? value : ""; });
const projectFilter = ref("ALL");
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
  status: statusFilter.value === "ALL" ? undefined : statusFilter.value,
  search: search.value || undefined,
}));

const { data, pending, error, refresh } = await useFetch<Paginated<RentalContract>>(
  "/api/proxy/rentals/contracts",
  { query },
);

watch([projectFilter, statusFilter], () => {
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

const statusOptions = ["DRAFT", "ACTIVE", "COMPLETED", "TERMINATED"].map((s) => ({
  label: t(`contractStatus.${s}`),
  value: s,
}));

const projectFilterOptions = computed(() => [
  { label: t("common.allProjects"), value: "ALL" },
  ...projectOptions.value,
]);
const statusFilterOptions = computed(() => [
  { label: t("contracts.allStatuses"), value: "ALL" },
  ...statusOptions,
]);

const hasActiveFilters = computed(
  () =>
    from.value !== "" || search.value !== "" ||
    projectFilter.value !== "ALL" ||
    statusFilter.value !== "ALL",
);

const clearFilters = () => {
  from.value = "";
  to.value = "";
  searchInput.value = "";
  search.value = "";
  projectFilter.value = "ALL";
  statusFilter.value = "ALL";
  page.value = 1;
};

// ── Create / edit modal ───────────────────────────────────────
const modalOpen = ref(false);
const editingId = ref<string | null>(null);

const emptyForm = () => ({
  number: "",
  title: "",
  projectId: "",
  total: "",
  startDate: "",
  endDate: "",
  terms: "",
  fileUrl: "",
  deposit: "0",
  securityDeposit: "0",
});
const form = reactive(emptyForm());

const schema = z.object({
  number: z.string().min(1, t("validation.number")),
  title: z.string().min(1, t("validation.title")).refine(isCleanText, t("validation.badWords")),
  projectId: z.string().min(1, t("validation.projectId")),
  total: z.string().min(1, t("validation.total")),
  startDate: z.string().min(1, t("validation.startDate")),
  endDate: z.string().min(1, t("validation.endDate")),
});

const saving = ref(false);
const formError = ref("");

const openCreate = () => {
  editingId.value = null;
  Object.assign(form, emptyForm());
  formError.value = "";
  modalOpen.value = true;
};

const openEdit = (c: RentalContract) => {
  editingId.value = c.id;
  Object.assign(form, {
    number: c.number,
    title: c.title,
    projectId: c.projectId,
    total: String(c.total),
    startDate: c.startDate.slice(0, 10),
    endDate: c.endDate.slice(0, 10),
    terms: c.terms ?? "",
    fileUrl: c.fileUrl ?? "",
    deposit: String(c.deposit ?? 0),
    securityDeposit: String(c.securityDeposit ?? 0),
  });
  formError.value = "";
  modalOpen.value = true;
};

const onSubmit = async () => {
  formError.value = "";
  const total = Number(form.total);
  if (!Number.isFinite(total) || total < 0) {
    formError.value = t("validation.incomplete");
    return;
  }
  if (form.endDate <= form.startDate) {
    formError.value = t("common.error");
    return;
  }
  saving.value = true;
  try {
    const body: Record<string, unknown> = {
      number: form.number.trim(),
      title: form.title.trim(),
      projectId: form.projectId,
      total,
      deposit: String(form.deposit || 0),
      securityDeposit: String(form.securityDeposit || 0),
      startDate: form.startDate,
      endDate: form.endDate,
    };
    if (form.terms.trim()) body.terms = form.terms.trim();
    if (form.fileUrl.trim()) body.fileUrl = form.fileUrl.trim();

    if (editingId.value) {
      await api.updateContract(editingId.value, body);
    } else {
      await api.createContract(body);
    }
    toast.add({
      title: t("contracts.saved"),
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
const detail = ref<RentalContract | null>(null);
const acceptedBy = ref("");
const acceptError = ref("");
const accepting = ref(false);
const canRecordAcceptance = computed(() => ["OWNER", "PROJECT_MANAGER", "SALES"].includes(user.value?.role ?? ""));

const recordAcceptance = async () => {
  if (!detail.value || !acceptedBy.value.trim() || accepting.value) return;
  accepting.value = true;
  acceptError.value = "";
  try {
    const accepted = await $fetch<Pick<RentalContract, "acceptedAt" | "acceptedBy">>(
      `/api/proxy/rentals/contracts/${encodeURIComponent(detail.value.id)}/acceptance`,
      { method: "POST", body: { acceptedBy: acceptedBy.value.trim() } },
    );
    Object.assign(detail.value, accepted);
    acceptedBy.value = "";
    await refresh();
  } catch (cause) {
    acceptError.value = errorMessage(cause);
  } finally {
    accepting.value = false;
  }
};
const detailPending = ref(false);
const transitioning = ref(false);

const { view } = useDocument();
/** Secondary actions for the "more" menu (view is the number link itself). */
const moreMenuItems = (c: RentalContract): DropdownMenuItem[][] => {
  const items: DropdownMenuItem[] = [
    {
      label: t("common.viewDocument"),
      icon: "solar:eye-linear",
      onSelect: () => view(`rentals/contracts/${c.id}/pdf`, `สัญญาเช่า ${c.number}`),
    },
  ];
  if (canWrite.value && c.status === "DRAFT") {
    items.push({
      label: t("common.edit"),
      icon: "solar:pen-linear",
      onSelect: () => openEdit(c),
    });
  }
  return [items];
};

const openDetail = async (c: RentalContract) => {
  acceptedBy.value = "";
  acceptError.value = "";
  detailOpen.value = true;
  detail.value = null;
  detailPending.value = true;
  try {
    detail.value = await api.contract(c.id);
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
      { label: t("contracts.activate"), value: "ACTIVE", icon: "solar:shield-check-linear", color: "success" },
      { label: t("contracts.terminate"), value: "TERMINATED", icon: "solar:close-circle-linear", color: "error" },
    ];
  }
  if (s === "ACTIVE") {
    return [
      { label: t("contracts.complete"), value: "COMPLETED", icon: "solar:check-circle-linear", color: "primary" },
      { label: t("contracts.terminate"), value: "TERMINATED", icon: "solar:close-circle-linear", color: "error" },
    ];
  }
  return [];
});

const changeStatus = async (status: string) => {
  if (!detail.value) return;
  transitioning.value = true;
  try {
    await api.updateContract(detail.value.id, { status });
    toast.add({
      title: t("contracts.saved"),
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
  const c = detail.value;
  detailOpen.value = false;
  openEdit(c);
};
</script>
