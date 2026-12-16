<template>
  <div class="space-y-5">
    <UButton to="/projects" variant="soft" color="neutral" icon="solar:alt-arrow-left-linear" size="sm">{{ t("projects.title") }}</UButton>
    <PageHeader :title="project?.name || t('common.loading')" :subtitle="project && `${project.code} · ${project.customer.name} · ${formatDate(project.startDate)} – ${formatDate(project.endDate)}`">
      <template v-if="project" #actions>
        <StatusBadge :status="project.status" kind="project" />
        <UButton v-if="scan" :to="scan.to" :icon="scan.icon">{{ scan.label }}</UButton>
        <UButton v-if="canWrite" variant="outline" color="neutral" icon="solar:pen-linear" @click="openEdit">{{ t("common.edit") }}</UButton>
        <UDropdownMenu v-if="actions.length" :items="actions" :content="{ align: 'end' }">
          <UButton variant="outline" color="neutral" trailing-icon="solar:alt-arrow-down-linear">การดำเนินการ</UButton>
        </UDropdownMenu>
      </template>
    </PageHeader>

    <ErrorState v-if="error" :message="String(error)" @retry="refresh" />

    <div v-else-if="pending && !project" class="space-y-4">
      <USkeleton class="h-24 w-full rounded-2xl" />
      <USkeleton class="h-64 w-full rounded-2xl" />
    </div>

    <template v-else-if="project">
      <UAlert v-if="project.status === 'CANCELLED'" color="error" variant="subtle" icon="solar:close-circle-linear" title="โปรเจกต์นี้ถูกยกเลิกแล้ว" />
      <ProjectStepper v-else :status="project.status" />
      <UTabs v-model="tab" :items="tabs" :content="false" variant="link" class="w-full" />
      <ProjectOverview v-if="tab === 'overview'" :project="project" @tab="tab = $event" />
      <ProjectSchedule v-else-if="tab === 'schedule'" :project="project" @saved="refresh" />
      <ProjectEquipment v-else-if="tab === 'equipment'" :project="project" @changed="refresh" @quoted="refresh().then(() => { tab = can('invoices') ? 'finance' : 'documents'; })" />
      <OperationsTable v-else-if="tab === 'team'" :config="operations.crew!" :project-id="project.id" embedded @saved="refresh" />
      <div v-else-if="tab === 'transport'" class="space-y-5">
        <OperationsTable :config="operations.transport!" :project-id="project.id" embedded @saved="refresh" />
        <OperationsTable v-if="can('subrentals')" :config="operations.subrentals!" :project-id="project.id" embedded />
      </div>
      <ProjectFinance v-else-if="tab === 'finance'" :project-id="project.id" @changed="refresh" />
      <ProjectDocuments v-else-if="tab === 'documents'" :project="project" />
      <OperationsTable v-else-if="tab === 'tasks'" :config="operations.tasks!" :project-id="project.id" embedded />
      <ProjectActivity v-else :project-id="project.id" />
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
              <NumberInput v-model="editState.budget" min="0" class="w-full" />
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
import type { DropdownMenuItem } from "@nuxt/ui";
import { isCleanText, PROJECT_STAGES, PROJECT_STATUSES } from "@rentflow/shared";
import { z } from "zod";
import { operations } from "~/config/operations";
import type { Customer, Paginated, ProjectDetail, User } from "~/types/api";

const { t } = useI18n();
const { can } = useCan();
const { formatDate } = useFormat();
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

// ── Tabs ──────────────────────────────────────────────────────
const tabs = computed(() => [
  { label: "ทั่วไป", value: "overview", icon: "solar:info-circle-linear" },
  { label: "ตารางเวลา", value: "schedule", icon: "solar:calendar-linear" },
  ...(can("rentals") ? [{ label: "อุปกรณ์", value: "equipment", icon: "solar:box-minimalistic-linear" }] : []),
  ...(can("team") ? [{ label: "ทีมงาน", value: "team", icon: "solar:users-group-two-rounded-linear" }] : []),
  ...(can("transport") ? [{ label: "ขนส่ง", value: "transport", icon: "solar:delivery-linear" }] : []),
  ...(can("invoices") ? [{ label: "การเงิน", value: "finance", icon: "solar:wallet-linear" }] : []),
  ...(can("rentals") ? [{ label: "เอกสาร", value: "documents", icon: "solar:folder-open-linear" }] : []),
  ...(can("tasks") ? [{ label: "งาน", value: "tasks", icon: "solar:checklist-minimalistic-linear" }] : []),
  { label: "กิจกรรม", value: "activity", icon: "solar:history-linear" },
]);
const tab = computed({
  get: () => tabs.value.find((item) => item.value === route.query.tab)?.value ?? "overview",
  set: (value: string | number) => { void router.replace({ query: { tab: value } }); },
});

// ── Actions ───────────────────────────────────────────────────
const { run } = useAction();
const { view } = useDocument();
const closed = computed(() => ["COMPLETED", "CANCELLED"].includes(project.value?.status ?? ""));
const scan = computed(() => {
  if (!project.value || !can("rentals", "write") || !can("inventory")) return undefined;
  const has = (status: string) => project.value?.reservations.some((row) => row.status === status);
  if (has("RESERVED") && !closed.value) return { label: "สแกนเบิกของ", icon: "solar:upload-linear", to: `/scanner?mode=out&project=${project.value.id}` };
  if (has("OUT")) return { label: "สแกนรับคืน", icon: "solar:download-linear", to: `/scanner?mode=in&project=${project.value.id}` };
  return undefined;
});
const setStatus = async (status: string) => {
  if (await run("status", () => api.updateProject(id.value, { status }), `เปลี่ยนสถานะเป็น "${t(`projectStatus.${status}`)}" แล้ว`)) await refresh();
};
const actions = computed<DropdownMenuItem[][]>(() => {
  const current = project.value;
  if (!current) return [];
  const next = PROJECT_STAGES[PROJECT_STAGES.findIndex((stage) => stage === current.status) + 1];
  const groups: DropdownMenuItem[][] = canWrite.value ? [[
    ...(next && !closed.value ? [{ label: `ขั้นถัดไป: ${t(`projectStatus.${next}`)}`, icon: "solar:arrow-right-linear", onSelect: () => setStatus(next) }] : []),
    {
      label: "เปลี่ยนสถานะ", icon: "solar:refresh-linear",
      children: PROJECT_STAGES.filter((stage) => stage !== current.status).map((stage) => ({ label: t(`projectStatus.${stage}`), onSelect: () => setStatus(stage) })),
    },
    { label: "สร้างจากโปรเจกต์นี้", icon: "solar:copy-linear", to: { path: "/projects/new", query: { template: current.id } } },
  ]] : [];
  if (can("rentals") && current.reservations.length) {
    groups.push([{ label: "ดูใบเช็กอุปกรณ์", icon: "solar:clipboard-check-linear", onSelect: () => view(`projects/${current.id}/checklist/pdf`, `ใบเช็กอุปกรณ์ ${current.code}`) }]);
  }
  if (canWrite.value) groups.push([
    ...(closed.value ? [] : [{ label: "ยกเลิกโปรเจกต์", icon: "solar:close-circle-linear", color: "error" as const, onSelect: () => setStatus("CANCELLED") }]),
    { label: t("common.delete"), icon: "solar:trash-bin-minimalistic-linear", color: "error" as const, onSelect: () => { deleteOpen.value = true; } },
  ]);
  return groups;
});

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

const statusOptions = PROJECT_STATUSES.map(
  (s) => ({ label: t(`projectStatus.${s}`), value: s as string }),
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
