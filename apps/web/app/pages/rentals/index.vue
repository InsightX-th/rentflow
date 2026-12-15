<template>
  <div class="space-y-5">
    <PageHeader :title="t('rentals.title')" :subtitle="t('rentals.subtitle')">
      <template #actions>
        <UButton v-if="canWrite" to="/rentals/kits" color="neutral" variant="soft">จองแพ็กเกจ</UButton>
        <UButton v-if="canWrite" color="primary" icon="solar:add-linear" @click="openCreate">
          {{ t("rentals.newBooking") }}
        </UButton>
      </template>
    </PageHeader>

    <UAlert
      v-if="!canWrite"
      :title="t('rentals.noWritePermission')"
      color="warning"
      variant="subtle"
      icon="solar:shield-warning-linear"
    />

    <!-- Toolbar -->
    <div class="flex flex-wrap items-center gap-2">
      <USelect
        v-model="projectFilter"
        :items="projectFilterOptions"
        :placeholder="t('rentals.selectProject')"
        class="w-full sm:w-56"
      />
      <USelect
        v-model="equipmentFilter"
        :items="equipmentFilterOptions"
        :placeholder="t('rentals.selectEquipment')"
        class="w-full sm:w-56"
      />
      <USelect
        v-model="statusFilter"
        :items="statusFilterOptions"
        :placeholder="t('rentals.selectStatus')"
        class="w-full sm:w-44"
      />
      <DateRangeFilter v-model:from="from" v-model:to="to" label="ช่วงเช่า" @change="page = 1" />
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
        {{ t("rentals.newBooking") }}
      </UButton>
    </EmptyState>

    <div v-else-if="data">
      <!-- Desktop table (≥640px) -->
      <div class="hidden overflow-hidden panel sm:block">
      <div class="overflow-x-auto">
        <table class="w-full text-sm">
          <thead>
            <tr class="border-b border-default bg-muted text-left text-xs text-muted">
              <th class="px-4 py-3 font-medium">{{ t("rentals.equipment") }}</th>
              <th class="px-4 py-3 font-medium">{{ t("rentals.project") }}</th>
              <th class="px-4 py-3 font-medium">{{ t("common.qty") }}</th>
              <th class="px-4 py-3 font-medium">{{ t("rentals.period") }}</th>
              <th class="px-4 py-3 font-medium">{{ t("common.status") }}</th>
              <th class="px-4 py-3 text-right font-medium">{{ t("common.actions") }}</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-default">
            <tr
              v-for="item in data.items"
              :key="item.id"
              class="cursor-pointer transition-colors hover:bg-muted/50"
              @click="router.push(`/rentals/${item.id}`)"
            >
              <td class="px-4 py-3">
                <NuxtLink
                  :to="`/rentals/${item.id}`"
                  class="font-medium text-default underline-offset-2 hover:text-primary hover:underline"
                  @click.stop
                >
                  {{ item.equipment?.name ?? "—" }}
                </NuxtLink>
                <p class="text-xs text-muted font-mono">{{ item.equipment?.sku }}</p>
              </td>
              <td class="px-4 py-3">
                <p class="text-toned">{{ item.project?.name ?? "—" }}</p>
                <p class="text-xs text-muted font-mono">{{ item.project?.code }}</p>
              </td>
              <td class="px-4 py-3 text-toned tabular-nums">{{ item.qty }}</td>
              <td class="px-4 py-3 text-toned tabular-nums sm:whitespace-nowrap">
                {{ formatDate(item.startDate) }} – {{ formatDate(item.endDate) }}
              </td>
              <td class="px-4 py-3">
                <StatusBadge :status="item.status" kind="rental" />
              </td>
              <td class="px-4 py-3 text-right">
                <UButton
                  variant="ghost"
                  color="neutral"
                  size="sm"
                  icon="solar:eye-linear"
                  :aria-label="t('common.details')"
                  @click.stop="router.push(`/rentals/${item.id}`)"
                />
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
              <NuxtLink
                :to="`/rentals/${item.id}`"
                class="block truncate font-medium text-default"
              >
                {{ item.equipment?.name ?? "—" }}
              </NuxtLink>
              <p class="mt-0.5 truncate font-mono text-xs text-muted">
                {{ item.equipment?.sku }}
              </p>
            </div>
            <StatusBadge :status="item.status" kind="rental" class="shrink-0" />
          </div>
          <div class="mt-3 flex items-center justify-between gap-2">
            <p class="min-w-0 truncate text-sm text-toned">
              {{ item.project?.name ?? "—" }} · {{ item.qty }}
            </p>
            <p class="shrink-0 text-xs text-muted tabular-nums">
              {{ formatDate(item.startDate) }} – {{ formatDate(item.endDate) }}
            </p>
          </div>
        </div>
        <div class="px-1 pt-1">
          <PaginationBar v-model:page="page" :page-size="PAGE_SIZE" :total="data.total" />
        </div>
      </div>
    </div>

    <!-- ── Create booking modal ───────────────────────────── -->
    <UModal v-model:open="modalOpen" :title="t('rentals.newBooking')">
      <template #body>
        <UForm :state="form" :schema="schema" class="space-y-4" @submit="onSubmit">
          <UAlert v-if="formError" :title="formError" color="error" variant="subtle" icon="solar:danger-triangle-linear" />

          <UFormField :label="t('rentals.project')" name="projectId" required>
            <USelect
              v-model="form.projectId"
              :items="projectOptions"
              :placeholder="t('rentals.selectProject')"
              class="w-full"
            />
          </UFormField>

          <UFormField :label="t('rentals.equipment')" name="equipmentId" required>
            <USelect
              v-model="form.equipmentId"
              :items="equipmentOptions"
              :placeholder="t('rentals.selectEquipment')"
              class="w-full"
            />
          </UFormField>

          <div class="grid gap-4 sm:grid-cols-2">
            <UFormField :label="t('rentals.startDate')" name="startDate" required>
              <DateField v-model="form.startDate" />
            </UFormField>
            <UFormField :label="t('rentals.endDate')" name="endDate" required>
              <DateField v-model="form.endDate" />
            </UFormField>
          </div>

          <div class="grid gap-4 sm:grid-cols-2">
            <UFormField :label="t('rentals.quantity')" name="qty" required>
              <UInput v-model="form.qty" type="number" min="1" step="1" class="w-full" />
            </UFormField>
            <UFormField :label="t('rentals.availability')">
              <div class="flex min-h-9 flex-wrap items-center gap-2 text-sm">
                <span
                  v-if="!form.equipmentId || !form.startDate || !form.endDate"
                  class="text-muted"
                >
                  {{ t("rentals.availabilityIdle") }}
                </span>
                <UIcon
                  v-else-if="checkingAvailability"
                  name="solar:loader-linear"
                  class="animate-spin text-muted"
                  :aria-label="t('rentals.availabilityChecking')"
                />
                <template v-else-if="availabilityError">
                  <span class="text-error">{{ t("rentals.availabilityError") }}</span>
                  <UButton
                    variant="ghost"
                    color="neutral"
                    size="xs"
                    :label="t('rentals.retryAvailability')"
                    @click="checkAvailability"
                  />
                </template>
                <span
                  v-else-if="availability !== null"
                  class="font-semibold tabular-nums"
                  :class="availability > 0 ? 'text-success' : 'text-error'"
                >
                  {{ t("rentals.availabilityOk", { n: availability }) }}
                </span>
              </div>
            </UFormField>
          </div>

          <UFormField :label="t('rentals.notes')" name="notes">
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
import type { Equipment, Paginated, Project, Rental } from "~/types/api";

const { t } = useI18n();
const { can } = useCan();
const { formatDate } = useFormat();
const api = useApi();
const toast = useToast();
const router = useRouter();

const PAGE_SIZE = 20;
const canWrite = computed(() => can("rentals", "write"));

// ── Filters ───────────────────────────────────────────────────
const page = ref(1);
const projectFilter = ref("ALL");
const equipmentFilter = ref("ALL");
const statusFilter = ref("ALL");

const from = ref("");
const to = ref("");
const query = computed(() => ({
  from: from.value || undefined,
  to: to.value || undefined,
  page: page.value,
  pageSize: PAGE_SIZE,
  projectId: projectFilter.value === "ALL" ? undefined : projectFilter.value,
  equipmentId: equipmentFilter.value === "ALL" ? undefined : equipmentFilter.value,
  status: statusFilter.value === "ALL" ? undefined : statusFilter.value,
}));

const { data, pending, error, refresh } = await useFetch<Paginated<Rental>>(
  "/api/proxy/rentals",
  { query },
);

watch([projectFilter, equipmentFilter, statusFilter], () => {
  page.value = 1;
});

// ── Dropdown data (projects + equipment are readable by every role) ──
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

const { data: equipmentData } = await useFetch<Paginated<Equipment>>(
  "/api/proxy/equipment",
  { query: { pageSize: 100 } },
);
const equipmentOptions = computed(() =>
  (equipmentData.value?.items ?? []).map((e) => ({
    label: `${e.sku} — ${e.name}`,
    value: e.id,
  })),
);

const statusOptions = ["RESERVED", "OUT", "RETURNED", "CANCELLED"].map((s) => ({
  label: t(`rentalStatus.${s}`),
  value: s,
}));

const projectFilterOptions = computed(() => [
  { label: t("common.allProjects"), value: "ALL" },
  ...projectOptions.value,
]);
const equipmentFilterOptions = computed(() => [
  { label: t("common.allEquipment"), value: "ALL" },
  ...equipmentOptions.value,
]);
const statusFilterOptions = computed(() => [
  { label: t("rentals.allStatuses"), value: "ALL" },
  ...statusOptions,
]);

const hasActiveFilters = computed(
  () =>
    from.value !== "" || projectFilter.value !== "ALL" ||
    equipmentFilter.value !== "ALL" ||
    statusFilter.value !== "ALL",
);

const clearFilters = () => {
  from.value = "";
  to.value = "";
  projectFilter.value = "ALL";
  equipmentFilter.value = "ALL";
  statusFilter.value = "ALL";
  page.value = 1;
};

// ── Create booking modal ──────────────────────────────────────
const modalOpen = ref(false);
const form = reactive({
  projectId: "",
  equipmentId: "",
  qty: "1",
  startDate: "",
  endDate: "",
  notes: "",
});

const schema = z.object({
  projectId: z.string().min(1, t("validation.projectId")),
  equipmentId: z.string().min(1, t("validation.equipmentId")),
  startDate: z.string().min(1, t("validation.startDate")),
  endDate: z.string().min(1, t("validation.endDate")),
});

const availability = ref<number | null>(null);
const availabilityError = ref(false);
const checkingAvailability = ref(false);
const saving = ref(false);
const formError = ref("");

const errorMessage = (err: unknown): string => {
  const d = (err as { data?: { message?: string | string[] } })?.data;
  const message = Array.isArray(d?.message) ? d.message[0] : d?.message;
  return message || t("common.error");
};

const openCreate = () => {
  Object.assign(form, {
    projectId: "",
    equipmentId: "",
    qty: "1",
    startDate: "",
    endDate: "",
    notes: "",
  });
  availability.value = null;
  availabilityError.value = false;
  formError.value = "";
  modalOpen.value = true;
};

const checkAvailability = async () => {
  availability.value = null;
  availabilityError.value = false;
  if (!form.equipmentId || !form.startDate || !form.endDate) return;
  checkingAvailability.value = true;
  try {
    const res = await api.rentalAvailability({
      equipmentId: form.equipmentId,
      startDate: form.startDate,
      endDate: form.endDate,
    });
    availability.value = res.availableQty;
  } catch {
    availabilityError.value = true;
  } finally {
    checkingAvailability.value = false;
  }
};

// Re-check availability whenever the equipment or the period changes.
watch(
  () => [form.equipmentId, form.startDate, form.endDate],
  () => {
    if (modalOpen.value) checkAvailability();
  },
);

const onSubmit = async () => {
  formError.value = "";
  const qty = Number(form.qty);
  if (!Number.isInteger(qty) || qty < 1) {
    formError.value = t("rentals.qtyInvalid");
    return;
  }
  if (availability.value !== null && qty > availability.value) {
    formError.value = t("rentals.overBook");
    return;
  }
  saving.value = true;
  try {
    const body: Record<string, unknown> = {
      projectId: form.projectId,
      equipmentId: form.equipmentId,
      qty,
      startDate: form.startDate,
      endDate: form.endDate,
    };
    if (form.notes.trim()) body.notes = form.notes.trim();

    const rental = await api.createRental(body);
    toast.add({
      title: t("rentals.bookingSaved"),
      color: "success",
      icon: "solar:check-circle-linear",
    });
    modalOpen.value = false;
    await refresh();
    await router.push(`/rentals/${rental.id}`);
  } catch (err) {
    formError.value = errorMessage(err);
  } finally {
    saving.value = false;
  }
};
</script>
