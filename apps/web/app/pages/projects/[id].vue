<template>
  <div class="space-y-6">
    <PageHeader
      :title="project?.name || t('common.loading')"
      :subtitle="project?.code"
    >
      <template #actions>
        <UButton v-if="can('projects', 'write') && project" :to="{ path: '/projects/new', query: { template: project.id } }" variant="soft">สร้างจากโปรเจกต์นี้</UButton>
        <StatusBadge v-if="project" :status="project.status" kind="project" />
        <UButton v-if="can('rentals') && project?.reservations.length" :href="`/api/proxy/projects/${project.id}/checklist/pdf`" external download variant="outline" color="neutral" icon="solar:clipboard-check-linear">ใบเช็กอุปกรณ์</UButton>
        <UButton
          v-if="canWrite && project"
          variant="outline"
          color="neutral"
          icon="solar:pen-linear"
          @click="openEdit"
        >
          {{ t("common.edit") }}
        </UButton>
        <UButton
          v-if="canWrite && project"
          variant="outline"
          color="error"
          icon="solar:trash-bin-minimalistic-linear"
          @click="deleteOpen = true"
        >
          {{ t("common.delete") }}
        </UButton>
      </template>
    </PageHeader>

    <UButton variant="link" color="neutral" icon="solar:alt-arrow-left-linear" size="sm" @click="router.push('/projects')">
      {{ t("common.back") }}
    </UButton>

    <ErrorState v-if="error" :message="String(error)" @retry="refresh" />

    <div v-else-if="pending && !project" class="space-y-4">
      <USkeleton class="h-40 w-full rounded-2xl" />
      <USkeleton class="h-64 w-full rounded-2xl" />
    </div>

    <template v-else-if="project">
      <!-- ── Info ─────────────────────────────────────────── -->
      <section class="panel p-5">
        <h2 class="mb-4 text-sm font-semibold text-default">{{ t("common.details") }}</h2>
        <dl class="grid gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <dt class="text-xs text-muted">{{ t("projects.customer") }}</dt>
            <dd class="mt-0.5 text-sm font-medium text-default">{{ project.customer?.name ?? "—" }}</dd>
          </div>
          <div>
            <dt class="text-xs text-muted">{{ t("projects.manager") }}</dt>
            <dd class="mt-0.5 text-sm font-medium text-default">{{ project.manager?.name ?? "—" }}</dd>
          </div>
          <div>
            <dt class="text-xs text-muted">{{ t("common.status") }}</dt>
            <dd class="mt-0.5"><StatusBadge :status="project.status" kind="project" /></dd>
          </div>
          <div>
            <dt class="text-xs text-muted">{{ t("projects.startDate") }}</dt>
            <dd class="mt-0.5 text-sm font-medium text-default tabular-nums">{{ formatDate(project.startDate) }}</dd>
          </div>
          <div>
            <dt class="text-xs text-muted">{{ t("projects.endDate") }}</dt>
            <dd class="mt-0.5 text-sm font-medium text-default tabular-nums">{{ formatDate(project.endDate) }}</dd>
          </div>
          <div v-if="project.budget !== undefined">
            <dt class="text-xs text-muted">{{ t("projects.budget") }}</dt>
            <dd class="mt-0.5 text-sm font-medium text-default tabular-nums">{{ formatMoney(project.budget) }}</dd>
          </div>
          <div>
            <dt class="text-xs text-muted">{{ t("projects.venue") }}</dt>
            <dd class="mt-0.5 text-sm font-medium text-default">{{ project.venue || "—" }}</dd>
          </div>
          <div>
            <dt class="text-xs text-muted">{{ t("projects.province") }}</dt>
            <dd class="mt-0.5 text-sm font-medium text-default">{{ project.province || "—" }}</dd>
          </div>
        </dl>
        <div v-if="project.notes" class="mt-4 border-t border-default pt-4">
          <p class="text-xs text-muted">{{ t("projects.notes") }}</p>
          <p class="mt-1 whitespace-pre-line text-sm text-toned">{{ project.notes }}</p>
        </div>
      </section>

      <!-- ── Reservations ─────────────────────────────────── -->
      <section class="panel p-5">
        <h2 class="mb-4 text-sm font-semibold text-default">
          {{ t("projects.reservations") }}
          <span class="ml-1 text-muted">({{ project.reservations?.length ?? 0 }})</span>
        </h2>
        <EmptyState v-if="!project.reservations?.length" :title="t('common.empty')" :description="t('common.emptyHint')" />
        <div v-else class="overflow-x-auto">
          <table v-stack class="stack-table w-full text-sm">
            <thead>
              <tr class="border-b border-default bg-muted text-left text-xs text-muted">
                <th class="px-3 py-2 font-medium">{{ t("catalog.name") }}</th>
                <th class="px-3 py-2 font-medium">{{ t("catalog.sku") }}</th>
                <th class="px-3 py-2 text-right font-medium">{{ t("common.qty") }}</th>
                <th class="px-3 py-2 font-medium">{{ t("projects.startDate") }}</th>
                <th class="px-3 py-2 font-medium">{{ t("projects.endDate") }}</th>
                <th class="px-3 py-2 font-medium">{{ t("common.status") }}</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-default">
              <tr v-for="res in project.reservations" :key="res.id">
                <td class="px-3 py-2.5 font-medium text-default">{{ res.equipment?.name ?? "—" }}</td>
                <td class="px-3 py-2.5 font-mono text-xs text-toned sm:whitespace-nowrap">{{ res.equipment?.sku ?? "—" }}</td>
                <td class="px-3 py-2.5 text-right text-toned tabular-nums">{{ res.qty }}</td>
                <td class="px-3 py-2.5 text-toned tabular-nums sm:whitespace-nowrap">{{ formatDate(res.startDate) }}</td>
                <td class="px-3 py-2.5 text-toned tabular-nums sm:whitespace-nowrap">{{ formatDate(res.endDate) }}</td>
                <td class="px-3 py-2.5">
                  <UBadge variant="subtle" size="sm" class="rounded-full">{{ res.status }}</UBadge>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <!-- ── Invoices (finance only) ─────────────────────── -->
      <section v-if="project.invoices" class="panel p-5">
        <h2 class="mb-4 text-sm font-semibold text-default">
          {{ t("projects.invoices") }}
          <span class="ml-1 text-muted">({{ project.invoices.length }})</span>
        </h2>
        <EmptyState v-if="!project.invoices.length" :title="t('common.empty')" :description="t('common.emptyHint')" />
        <div v-else class="space-y-2">
          <NuxtLink
            v-for="inv in project.invoices"
            :key="inv.id"
            :to="`/invoices/${inv.id}`"
            class="flex items-center justify-between gap-3 rounded-xl border border-default px-4 py-3 transition-colors hover:bg-muted/50"
          >
            <div class="min-w-0">
              <p class="truncate text-sm font-medium text-default">{{ inv.number }}</p>
              <p class="text-xs text-muted tabular-nums">{{ t("invoices.dueDate") }} {{ formatDate(inv.dueDate) }}</p>
            </div>
            <div class="flex items-center gap-3">
              <span class="text-sm font-semibold text-default tabular-nums">{{ formatMoney(inv.total) }}</span>
              <StatusBadge :status="inv.status" kind="invoice" />
            </div>
          </NuxtLink>
        </div>
      </section>

      <!-- ── Team ────────────────────────────────────────── -->
      <section class="panel p-5">
        <h2 class="mb-4 text-sm font-semibold text-default">
          {{ t("projects.assignments") }}
          <span class="ml-1 text-muted">({{ project.assignments?.length ?? 0 }})</span>
        </h2>
        <EmptyState v-if="!project.assignments?.length" :title="t('common.empty')" :description="t('common.emptyHint')" />
        <ul v-else class="grid gap-2 sm:grid-cols-2">
          <li
            v-for="asg in project.assignments"
            :key="asg.id"
            class="flex items-center justify-between gap-3 rounded-xl border border-default px-4 py-2.5"
          >
            <span class="text-sm font-medium text-default">{{ asg.user?.name ?? "—" }}</span>
            <span class="text-xs text-muted">{{ asg.role || "—" }}</span>
          </li>
        </ul>
      </section>

      <!-- ── Contracts ───────────────────────────────────── -->
      <section v-if="project.contracts?.length" class="panel p-5">
        <h2 class="mb-4 text-sm font-semibold text-default">
          {{ t("projects.contracts") }}
          <span class="ml-1 text-muted">({{ project.contracts.length }})</span>
        </h2>
        <div class="space-y-2">
          <div
            v-for="ct in project.contracts"
            :key="ct.id"
            class="flex items-center justify-between gap-3 rounded-xl border border-default px-4 py-3"
          >
            <div class="min-w-0">
              <p class="truncate text-sm font-medium text-default">{{ ct.title }}</p>
              <p class="text-xs text-muted font-mono">{{ ct.number }}</p>
            </div>
            <span class="text-sm font-semibold text-default tabular-nums">{{ formatMoney(ct.total) }}</span>
          </div>
        </div>
      </section>
    </template>

    <!-- ── Edit modal ────────────────────────────────────── -->
    <UModal v-model:open="editOpen" :title="t('projects.edit')">
      <template #body>
        <UForm v-if="project" :state="editState" :schema="editSchema" class="space-y-4" @submit="onSave">
          <UAlert v-if="editError" :title="editError" color="error" variant="subtle" icon="solar:danger-triangle-linear" />

          <UFormField :label="t('projects.name')" name="name" required>
            <UInput v-model="editState.name" class="w-full" />
          </UFormField>

          <div class="grid gap-4 sm:grid-cols-2">
            <UFormField :label="t('projects.customer')" name="customerId" required>
              <USelect v-model="editState.customerId" :items="customerOptions" class="w-full" />
            </UFormField>
            <UFormField v-if="canReadUsers" :label="t('projects.manager')" name="managerId">
              <USelect
                v-model="editState.managerId"
                :items="[{ label: '—', value: 'ALL' }, ...managerOptions]"
                class="w-full"
              />
            </UFormField>
          </div>

          <div class="grid gap-4 sm:grid-cols-2">
            <UFormField :label="t('projects.startDate')" name="startDate" required>
              <DateField v-model="editState.startDate" />
            </UFormField>
            <UFormField :label="t('projects.endDate')" name="endDate" required>
              <DateField v-model="editState.endDate" />
            </UFormField>
          </div>

          <div class="grid gap-4 sm:grid-cols-2">
            <UFormField :label="t('common.status')" name="status">
              <USelect v-model="editState.status" :items="statusOptions" class="w-full" />
            </UFormField>
            <UFormField v-if="can('invoices')" :label="t('projects.budget')" name="budget" :hint="t('common.thb')">
              <UInput v-model="editState.budget" type="number" min="0" class="w-full" />
            </UFormField>
          </div>

          <div class="grid gap-4 sm:grid-cols-2">
            <UFormField :label="t('projects.venue')" name="venue">
              <UInput v-model="editState.venue" class="w-full" />
            </UFormField>
            <UFormField :label="t('projects.province')" name="province">
              <UInput v-model="editState.province" class="w-full" />
            </UFormField>
          </div>

          <UFormField :label="t('projects.notes')" name="notes">
            <UTextarea v-model="editState.notes" :rows="3" class="w-full" />
          </UFormField>

          <div class="flex justify-end gap-2">
            <UButton variant="outline" color="neutral" @click="editOpen = false">
              {{ t("common.cancel") }}
            </UButton>
            <UButton type="submit" color="primary" :loading="saving">
              {{ t("common.save") }}
            </UButton>
          </div>
        </UForm>
      </template>
    </UModal>

    <!-- ── Delete confirm ────────────────────────────────── -->
    <ConfirmDialog
      :open="deleteOpen"
      :title="t('projects.deleteProject')"
      :message="t('common.deleteConfirm')"
      :loading="deleting"
      @confirm="onDelete"
      @cancel="deleteOpen = false"
    />
  </div>
</template>

<script setup lang="ts">
import { isCleanText } from "@rentflow/shared";
import { z } from "zod";
import type { Customer, Paginated, ProjectDetail, User } from "~/types/api";

const { t } = useI18n();
const { can } = useCan();
const { formatDate, formatMoney } = useFormat();
const api = useApi();
const toast = useToast();
const router = useRouter();
const route = useRoute();

const canWrite = computed(() => can("projects", "write"));
const canReadUsers = computed(() => can("users", "read"));

const id = computed(() => String(route.params.id ?? ""));

const {
  data: project,
  pending,
  error,
  refresh,
} = await useFetch<ProjectDetail>(() => `/api/proxy/projects/${id.value}`);

// Detail components are reused when navigating between projects, so re-fetch
// explicitly when the id changes.
watch(id, () => refresh());

// ── Edit modal ────────────────────────────────────────────────
const editOpen = ref(false);
const editState = reactive({
  name: "",
  customerId: "",
  managerId: "ALL",
  venue: "",
  province: "",
  startDate: "",
  endDate: "",
  status: "DRAFT",
  budget: "" as string,
  notes: "",
});

const { data: customerData } = await useFetch<Paginated<Customer>>(
  "/api/proxy/customers",
  { query: { pageSize: 100 }, enabled: canWrite },
);
const customerOptions = computed(() =>
  (customerData.value?.items ?? []).map((c) => ({ label: c.name, value: c.id })),
);

const { data: userData } = await useFetch<User[]>("/api/proxy/users", {
  enabled: canReadUsers,
});
const managerOptions = computed(() =>
  (userData.value ?? []).map((u) => ({ label: u.name, value: u.id })),
);

const statusOptions = ["DRAFT", "CONFIRMED", "IN_PROGRESS", "COMPLETED", "CANCELLED"].map(
  (s) => ({ label: t(`projectStatus.${s}`), value: s }),
);

const editSchema = z.object({
  name: z.string().min(1, t("validation.name")).refine(isCleanText, t("validation.badWords")),
  customerId: z.string().min(1, t("validation.customerId")),
  startDate: z.string().min(1, t("validation.startDate")),
  endDate: z.string().min(1, t("validation.endDate")),
});

const toInputDate = (value: string | undefined): string => {
  if (!value) return "";
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? "" : d.toISOString().slice(0, 10);
};

const openEdit = () => {
  if (!project.value) return;
  const p = project.value;
  editState.name = p.name;
  editState.customerId = p.customerId;
  editState.managerId = p.manager?.id ?? "ALL";
  editState.venue = p.venue ?? "";
  editState.province = p.province ?? "";
  editState.startDate = toInputDate(p.startDate);
  editState.endDate = toInputDate(p.endDate);
  editState.status = p.status;
  editState.budget = p.budget !== undefined && p.budget !== null ? String(p.budget) : "";
  editState.notes = p.notes ?? "";
  editOpen.value = true;
};

const saving = ref(false);
const editError = ref("");

const errorMessage = (err: unknown): string => {
  const data = (err as { data?: { message?: string | string[] } })?.data;
  const message = Array.isArray(data?.message) ? data.message[0] : data?.message;
  return message || t("common.error");
};

const onSave = async () => {
  if (!project.value) return;
  editError.value = "";
  saving.value = true;
  try {
    const body: Record<string, unknown> = {
      name: editState.name.trim(),
      customerId: editState.customerId,
      startDate: editState.startDate,
      endDate: editState.endDate,
      status: editState.status,
    };
    body.managerId =
      editState.managerId && editState.managerId !== "ALL" ? editState.managerId : null;
    if (editState.venue.trim()) body.venue = editState.venue.trim();
    else body.venue = null;
    if (editState.province.trim()) body.province = editState.province.trim();
    else body.province = null;
    if (can("invoices")) body.budget = editState.budget !== "" ? Number(editState.budget) : null;
    body.notes = editState.notes.trim() || null;

    await api.updateProject(project.value.id, body);
    toast.add({ title: t("projects.saved"), color: "success", icon: "solar:check-circle-linear" });
    editOpen.value = false;
    await refresh();
  } catch (err) {
    editError.value = errorMessage(err);
  } finally {
    saving.value = false;
  }
};

// ── Delete ────────────────────────────────────────────────────
const deleteOpen = ref(false);
const deleting = ref(false);

const onDelete = async () => {
  if (!project.value) return;
  deleting.value = true;
  try {
    await api.deleteProject(project.value.id);
    toast.add({ title: t("projects.deleted"), color: "success", icon: "solar:check-circle-linear" });
    deleteOpen.value = false;
    await router.push("/projects");
  } catch (err) {
    toast.add({ title: errorMessage(err), color: "error", icon: "solar:danger-triangle-linear" });
  } finally {
    deleting.value = false;
  }
};
</script>
