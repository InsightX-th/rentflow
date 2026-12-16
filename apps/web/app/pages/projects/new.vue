<template>
  <div class="mx-auto max-w-3xl space-y-5">
    <PageHeader :title="t('projects.new')" :subtitle="t('projects.subtitle')">
      <template #actions>
        <UButton variant="outline" color="neutral" icon="solar:alt-arrow-left-linear" @click="router.push('/projects')">
          {{ t("common.back") }}
        </UButton>
      </template>
    </PageHeader>

    <UAlert
      v-if="!canWrite"
      :title="t('projects.noWritePermission')"
      color="warning"
      variant="subtle"
      icon="solar:shield-warning-linear"
    />

    <div v-else class="panel p-6">
      <UForm :state="state" :schema="schema" class="space-y-5" @submit="onSubmit">
        <UAlert v-if="formError" :title="formError" color="error" variant="subtle" icon="solar:danger-triangle-linear" />

        <div class="grid gap-4 sm:grid-cols-2">
          <UFormField :label="t('projects.code')" name="code" required>
            <UInput v-model="state.code" class="w-full" placeholder="PRJ-001" />
          </UFormField>
          <UFormField :label="t('projects.name')" name="name" required>
            <UInput v-model="state.name" class="w-full" />
          </UFormField>
        </div>

        <div class="grid gap-4 sm:grid-cols-2">
          <UFormField :label="t('projects.customer')" name="customerId" required>
            <USelect
              v-model="state.customerId"
              :items="customerOptions"
              :placeholder="t('projects.selectCustomer')"
              class="w-full"
            />
          </UFormField>
          <UFormField v-if="canReadUsers" :label="t('projects.manager')" name="managerId">
            <USelect
              v-model="state.managerId"
              :items="[{ label: '—', value: 'ALL' }, ...managerOptions]"
              :placeholder="t('projects.manager')"
              class="w-full"
            />
          </UFormField>
        </div>

        <div class="grid gap-4 sm:grid-cols-2">
          <UFormField :label="t('projects.startDate')" name="startDate" required>
            <DateField v-model="state.startDate" />
          </UFormField>
          <UFormField :label="t('projects.endDate')" name="endDate" required>
            <DateField v-model="state.endDate" />
          </UFormField>
        </div>

        <div class="grid gap-4 sm:grid-cols-2">
          <UFormField :label="t('projects.venue')" name="venue">
            <UInput v-model="state.venue" class="w-full" />
          </UFormField>
          <UFormField :label="t('projects.province')" name="province">
            <UInput v-model="state.province" class="w-full" />
          </UFormField>
        </div>

        <div class="grid gap-4 sm:grid-cols-2">
          <UFormField :label="t('common.status')" name="status">
            <USelect v-model="state.status" :items="statusOptions" class="w-full" />
          </UFormField>
          <UFormField v-if="can('invoices')" :label="t('projects.budget')" name="budget" :hint="t('common.thb')">
            <NumberInput v-model="state.budget" min="0" class="w-full" />
          </UFormField>
        </div>

        <UFormField :label="t('projects.notes')" name="notes">
          <UTextarea v-model="state.notes" class="w-full" :rows="3" />
        </UFormField>

        <div class="flex justify-end gap-2 border-t border-default pt-4">
          <UButton variant="outline" color="neutral" @click="router.push('/projects')">
            {{ t("common.cancel") }}
          </UButton>
          <UButton type="submit" color="primary" :loading="submitting" icon="solar:diskette-linear">
            {{ t("common.create") }}
          </UButton>
        </div>
      </UForm>
    </div>
  </div>
</template>

<script setup lang="ts">
import { isCleanText, PROJECT_STAGES } from "@rentflow/shared";
import { z } from "zod";
import type { Customer, Paginated, Project, User } from "~/types/api";

const { t } = useI18n();
const { can } = useCan();
const api = useApi();
const toast = useToast();
const router = useRouter();

const canWrite = computed(() => can("projects", "write"));
const canReadUsers = computed(() => can("users", "read"));

const schema = z.object({
  code: z.string().min(1, t("validation.code")),
  name: z.string().min(1, t("validation.name")).refine(isCleanText, t("validation.badWords")),
  customerId: z.string().min(1, t("validation.customerId")),
  startDate: z.string().min(1, t("validation.startDate")),
  endDate: z.string().min(1, t("validation.endDate")),
});

const state = reactive({
  code: "",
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

const route = useRoute();
if (typeof route.query.customerId === "string") state.customerId = route.query.customerId;
const fromTemplate = typeof route.query.template === "string" ? route.query.template : undefined;
if (fromTemplate && canWrite.value) {
  const request = useRequestFetch();
  const { data: template } = await useAsyncData(`project-template-${fromTemplate}`,
    () => request<Project>(`/api/proxy/projects/${encodeURIComponent(fromTemplate)}`));
  if (template.value) {
    const source = template.value;
    Object.assign(state, { name: source.name, customerId: source.customerId, venue: source.venue ?? "",
      province: source.province ?? "", notes: source.notes ?? "" });
  }
}

// Customers drive the required customer picker. Only roles that may write
// projects can read customers, so gate the fetch on the same permission.
const { data: customerData } = await useFetch<Paginated<Customer>>(
  "/api/proxy/customers",
  { query: { pageSize: 100 }, enabled: canWrite },
);
const customerOptions = computed(() =>
  (customerData.value?.items ?? []).map((c) => ({ label: c.name, value: c.id })),
);

// Manager is optional and only OWNER may list users.
const { data: userData } = await useFetch<User[]>("/api/proxy/users", {
  enabled: canReadUsers,
});
const managerOptions = computed(() =>
  (userData.value ?? []).map((u) => ({ label: u.name, value: u.id })),
);

const statusOptions = PROJECT_STAGES.slice(0, 4).map((s) => ({
  label: t(`projectStatus.${s}`),
  value: s as string,
}));

const submitting = ref(false);
const formError = ref("");

const errorMessage = (err: unknown): string => {
  const data = (err as { data?: { message?: string | string[] } })?.data;
  const message = Array.isArray(data?.message) ? data.message[0] : data?.message;
  return message || t("common.error");
};

const onSubmit = async () => {
  formError.value = "";
  submitting.value = true;
  try {
    const body: Record<string, unknown> = {
      code: state.code.trim(),
      name: state.name.trim(),
      customerId: state.customerId,
      startDate: state.startDate,
      endDate: state.endDate,
    };
    if (state.managerId && state.managerId !== "ALL") body.managerId = state.managerId;
    if (state.venue.trim()) body.venue = state.venue.trim();
    if (state.province.trim()) body.province = state.province.trim();
    if (state.status) body.status = state.status;
    if (can("invoices") && state.budget !== "") body.budget = Number(state.budget);
    if (state.notes.trim()) body.notes = state.notes.trim();

    const project = await api.createProject(body);
    toast.add({ title: t("projects.saved"), color: "success", icon: "solar:check-circle-linear" });
    await router.push(`/projects/${project.id}`);
  } catch (err) {
    formError.value = errorMessage(err);
  } finally {
    submitting.value = false;
  }
};
</script>
