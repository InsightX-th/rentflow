<template>
  <div class="space-y-6">
    <PageHeader :title="t('settings.title')" :subtitle="t('settings.subtitle')">
      <template #actions>
        <UButton
          v-if="allowed"
          color="primary"
          icon="solar:add-linear"
          @click="openCreate"
        >
          {{ t("settings.addUser") }}
        </UButton>
      </template>
    </PageHeader>

    <!-- Access denied for non-OWNER roles -->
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

    <template v-else>
      <ErrorState v-if="error" :message="String(error)" @retry="refresh" />

      <div v-else-if="pending" class="space-y-3">
        <USkeleton v-for="n in 5" :key="n" class="h-14 w-full rounded-xl" />
      </div>

      <template v-else-if="users">
        <!-- Users -->
        <section class="space-y-3">
          <div class="flex flex-wrap items-center gap-2">
            <h2 class="text-sm font-semibold text-default">
              {{ t("settings.users") }}
            </h2>
            <UBadge color="neutral" variant="subtle" size="xs" class="tabular-nums">
              {{ filteredUsers.length }}
            </UBadge>
            <UInput
              v-model="search"
              icon="solar:magnifier-linear"
              :placeholder="t('common.search')"
              class="ml-auto w-full sm:w-64"
            />
          </div>

          <EmptyState
            v-if="filteredUsers.length === 0"
            :title="search.trim() ? t('common.noFilterResults') : t('common.empty')"
          />

          <div v-else class="hidden overflow-hidden rounded-2xl border border-default bg-elevated sm:block">
            <div class="overflow-x-auto">
              <table class="w-full text-sm">
                <thead>
                  <tr class="border-b border-default text-left text-[11px] uppercase tracking-wider text-muted">
                    <th class="px-4 py-3 font-medium">{{ t("common.name") }}</th>
                    <th class="px-4 py-3 font-medium">{{ t("settings.email") }}</th>
                    <th class="px-4 py-3 font-medium">{{ t("settings.role") }}</th>
                    <th class="px-4 py-3 font-medium">{{ t("common.status") }}</th>
                    <th class="px-4 py-3 text-right font-medium">{{ t("common.actions") }}</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-default">
                  <tr
                    v-for="u in filteredUsers"
                    :key="u.id"
                    class="transition-colors hover:bg-muted/50"
                  >
                    <td class="px-4 py-3">
                      <p class="font-medium text-default">
                        {{ u.name }}
                        <span
                          v-if="u.id === user?.id"
                          class="ml-1 text-xs text-muted"
                        >
                          ({{ t("settings.you") }})
                        </span>
                      </p>
                      <p v-if="u.phone" class="text-xs tabular-nums text-muted">{{ u.phone }}</p>
                    </td>
                    <td class="px-4 py-3 text-toned">{{ u.email }}</td>
                    <td class="px-4 py-3">
                      <UBadge
                        :color="roleColor[u.role] ?? 'neutral'"
                        variant="subtle"
                        size="sm"
                      >
                        {{ t(`roles.${u.role}`) }}
                      </UBadge>
                    </td>
                    <td class="px-4 py-3">
                      <UBadge
                        :color="u.isActive ? 'success' : 'neutral'"
                        variant="subtle"
                        size="sm"
                      >
                        {{ u.isActive ? t("settings.active") : t("settings.inactive") }}
                      </UBadge>
                    </td>
                    <td class="px-4 py-3 text-right">
                      <div class="flex justify-end gap-1">
                        <UButton
                          variant="ghost"
                          color="neutral"
                          size="sm"
                          icon="solar:pen-linear"
                          :aria-label="t('settings.editUser')"
                          @click="openEdit(u)"
                        />
                        <UButton
                          v-if="u.id !== user?.id"
                          variant="ghost"
                          :color="u.isActive ? 'warning' : 'success'"
                          size="sm"
                          :icon="u.isActive ? 'solar:toggle-right-linear' : 'solar:toggle-left-linear'"
                          :aria-label="u.isActive ? t('settings.deactivate') : t('settings.activate')"
                          :loading="togglingId === u.id"
                          @click="toggleActive(u)"
                        />
                      </div>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          <!-- Mobile user cards -->
          <div v-if="filteredUsers.length > 0" class="space-y-2 sm:hidden">
            <div
              v-for="u in filteredUsers"
              :key="u.id"
              class="rounded-2xl border border-default bg-elevated p-4"
            >
              <div class="flex items-start justify-between gap-3">
                <div class="min-w-0">
                  <p class="truncate font-medium text-default">{{ u.name }}</p>
                  <p class="mt-0.5 truncate text-xs text-muted">{{ u.email }}</p>
                </div>
                <UBadge
                  :color="u.isActive ? 'success' : 'neutral'"
                  variant="subtle"
                  size="sm"
                  class="shrink-0"
                >
                  {{ u.isActive ? t("settings.active") : t("settings.inactive") }}
                </UBadge>
              </div>
              <div class="mt-3 flex items-center justify-between gap-2">
                <UBadge
                  :color="roleColor[u.role] ?? 'neutral'"
                  variant="subtle"
                  size="sm"
                >
                  {{ t(`roles.${u.role}`) }}
                </UBadge>
                <div class="flex gap-1">
                  <UButton
                    variant="ghost"
                    color="neutral"
                    size="xs"
                    icon="solar:pen-linear"
                    :aria-label="t('settings.editUser')"
                    @click="openEdit(u)"
                  />
                  <UButton
                    v-if="u.id !== user?.id"
                    variant="ghost"
                    :color="u.isActive ? 'warning' : 'success'"
                    size="xs"
                    :icon="u.isActive ? 'solar:toggle-right-linear' : 'solar:toggle-left-linear'"
                    :aria-label="u.isActive ? t('settings.deactivate') : t('settings.activate')"
                    :loading="togglingId === u.id"
                    @click="toggleActive(u)"
                  />
                </div>
              </div>
            </div>
          </div>
        </section>

        <!-- Permission matrix -->
        <section class="rounded-2xl border border-default bg-elevated p-5">
          <div class="mb-1 flex items-center gap-2">
            <h2 class="text-sm font-semibold text-default">
              {{ t("settings.permissions") }}
            </h2>
          </div>
          <p class="mb-4 text-xs text-muted">{{ t("settings.permissionsHint") }}</p>

          <div class="overflow-x-auto">
            <table class="w-full text-sm">
              <thead>
                <tr class="border-b border-default text-left text-[11px] uppercase tracking-wider text-muted">
                  <th class="px-3 py-2 font-medium">{{ t("settings.resource") }}</th>
                  <th class="px-3 py-2 font-medium">{{ t("settings.readAccess") }}</th>
                  <th class="px-3 py-2 font-medium">{{ t("settings.writeAccess") }}</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-default">
                <tr v-for="rule in permissionMatrix" :key="rule.resource">
                  <td class="whitespace-nowrap px-3 py-2.5 font-medium text-default">
                    {{ t(`settings.resources.${rule.resource}`) }}
                  </td>
                  <td class="px-3 py-2.5">
                    <div class="flex flex-wrap gap-1">
                      <UBadge
                        v-for="chip in roleChips(rule.read)"
                        :key="chip"
                        color="info"
                        variant="subtle"
                        size="xs"
                      >
                        {{ chip }}
                      </UBadge>
                    </div>
                  </td>
                  <td class="px-3 py-2.5">
                    <div class="flex flex-wrap gap-1">
                      <UBadge
                        v-for="chip in roleChips(rule.write)"
                        :key="chip"
                        color="primary"
                        variant="subtle"
                        size="xs"
                      >
                        {{ chip }}
                      </UBadge>
                    </div>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      </template>
    </template>

    <!-- ── Create / edit user modal ───────────────────────────── -->
    <UModal
      v-model:open="modalOpen"
      :title="editingId ? t('settings.editUser') : t('settings.addUser')"
    >
      <template #body>
        <UForm :state="form" :schema="activeSchema" class="space-y-4" @submit="onSubmit">
          <UAlert
            v-if="formError"
            :title="formError"
            color="error"
            variant="subtle"
            icon="solar:danger-triangle-linear"
          />

          <UFormField v-if="!editingId" :label="t('settings.email')" name="email" required>
            <UInput v-model="form.email" type="email" class="w-full" autocomplete="off" />
          </UFormField>
          <UFormField v-else :label="t('settings.email')">
            <UInput :model-value="form.email" disabled class="w-full" />
          </UFormField>

          <UFormField :label="t('common.name')" name="name" required>
            <UInput v-model="form.name" class="w-full" />
          </UFormField>

          <div class="grid gap-4 sm:grid-cols-2">
            <UFormField :label="t('settings.role')" name="role" required>
              <USelect
                v-model="form.role"
                :items="roleOptions"
                :disabled="isSelf"
                class="w-full"
              />
            </UFormField>
            <UFormField v-if="editingId" :label="t('settings.active')" name="isActive">
              <UToggle v-model="form.isActive" :disabled="isSelf" />
            </UFormField>
          </div>

          <UAlert
            v-if="isSelf"
            :title="t('settings.selfGuard')"
            color="info"
            variant="subtle"
            icon="solar:info-circle-linear"
          />

          <UFormField
            :label="editingId ? t('settings.newPassword') : t('auth.password')"
            name="password"
            :required="!editingId"
          >
            <UInput
              v-model="form.password"
              type="password"
              class="w-full"
              autocomplete="new-password"
              :placeholder="editingId ? t('settings.keepPassword') : t('settings.passwordPlaceholder')"
            />
          </UFormField>

          <UFormField :label="t('settings.phone')" name="phone">
            <UInput v-model="form.phone" class="w-full" />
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
  </div>
</template>

<script setup lang="ts">
import { z } from "zod";
import type { Role, User } from "~/types/api";
import { allRoles, permissionMatrix } from "~/config/permissions";

const { t } = useI18n();
const { can } = useCan();
const { user } = useAuth();
const api = useApi();
const toast = useToast();

/** User management is OWNER-only in the API permission matrix. */
const allowed = computed(() => can("users"));

const { data: users, pending, error, refresh } =
  await useFetch<User[]>("/api/proxy/users");

// ── User list filter ────────────────────────────────────────────
const search = ref("");

const filteredUsers = computed(() => {
  const q = search.value.trim().toLowerCase();
  const items = users.value ?? [];
  if (!q) return items;
  return items.filter(
    (u) =>
      u.name.toLowerCase().includes(q) ||
      u.email.toLowerCase().includes(q) ||
      (u.phone ?? "").toLowerCase().includes(q) ||
      t(`roles.${u.role}`).toLowerCase().includes(q),
  );
});

const roleOptions = computed(() =>
  allRoles.map((role): { label: string; value: string } => ({
    label: t(`roles.${role}`),
    value: role,
  })),
);

type BadgeColor = "neutral" | "info" | "primary" | "success" | "warning" | "error";

const roleColor: Record<string, BadgeColor> = {
  OWNER: "error",
  PROJECT_MANAGER: "primary",
  SALES: "info",
  WAREHOUSE: "warning",
  TECHNICIAN: "info",
  FINANCE: "success",
  CREW: "neutral",
};

const errorMessage = (err: unknown): string => {
  const d = (err as { data?: { message?: string | string[] } })?.data;
  const message = Array.isArray(d?.message) ? d.message[0] : d?.message;
  return message || t("common.error");
};

// ── Create / edit modal ─────────────────────────────────────────
const modalOpen = ref(false);
const editingId = ref<string | null>(null);
const saving = ref(false);
const formError = ref("");

const form = reactive({
  email: "",
  name: "",
  role: "",
  password: "",
  phone: "",
  isActive: true,
});

const isSelf = computed(
  () => editingId.value !== null && editingId.value === user.value?.id,
);

const createSchema = z.object({
  email: z.string().min(1, t("common.required")).email(),
  name: z.string().min(1, t("common.required")),
  role: z.string().min(1, t("common.required")),
  password: z.string().min(12, t("settings.passwordTooShort")),
});

const editSchema = z.object({
  name: z.string().min(1, t("common.required")),
  role: z.string().min(1, t("common.required")),
  password: z
    .union([z.literal(""), z.string().min(12, t("settings.passwordTooShort"))])
    .optional(),
});

const activeSchema = computed(() =>
  editingId.value ? editSchema : createSchema,
);

const openCreate = () => {
  editingId.value = null;
  Object.assign(form, {
    email: "",
    name: "",
    role: "",
    password: "",
    phone: "",
    isActive: true,
  });
  formError.value = "";
  modalOpen.value = true;
};

const openEdit = (u: User) => {
  editingId.value = u.id;
  Object.assign(form, {
    email: u.email,
    name: u.name,
    role: u.role,
    password: "",
    phone: u.phone ?? "",
    isActive: u.isActive,
  });
  formError.value = "";
  modalOpen.value = true;
};

const onSubmit = async () => {
  formError.value = "";
  saving.value = true;
  try {
    if (editingId.value) {
      const body: Record<string, unknown> = {
        name: form.name.trim(),
      };
      // The API rejects role changes / deactivation on your own account,
      // so only send them for other users.
      if (!isSelf.value) {
        body.role = form.role;
        body.isActive = form.isActive;
      }
      if (form.phone.trim()) body.phone = form.phone.trim();
      if (form.password) body.password = form.password;
      await api.updateUser(editingId.value, body);
      toast.add({
        title: t("settings.userSaved"),
        color: "success",
        icon: "solar:check-circle-linear",
      });
    } else {
      const body: Record<string, unknown> = {
        email: form.email.trim(),
        name: form.name.trim(),
        role: form.role,
        password: form.password,
      };
      if (form.phone.trim()) body.phone = form.phone.trim();
      await api.createUser(body);
      toast.add({
        title: t("settings.userCreated"),
        color: "success",
        icon: "solar:check-circle-linear",
      });
    }
    modalOpen.value = false;
    await refresh();
  } catch (err) {
    formError.value = errorMessage(err);
  } finally {
    saving.value = false;
  }
};

// ── Activate / deactivate ───────────────────────────────────────
const togglingId = ref<string | null>(null);

const toggleActive = async (u: User) => {
  if (u.id === user.value?.id) {
    toast.add({
      title: t("settings.selfGuard"),
      color: "warning",
      icon: "solar:danger-triangle-linear",
    });
    return;
  }
  togglingId.value = u.id;
  try {
    await api.updateUser(u.id, { isActive: !u.isActive });
    toast.add({
      title: t("common.saved"),
      color: "success",
      icon: "solar:check-circle-linear",
    });
    await refresh();
  } catch (err) {
    toast.add({
      title: errorMessage(err),
      color: "error",
      icon: "solar:danger-triangle-linear",
    });
  } finally {
    togglingId.value = null;
  }
};

// ── Permission matrix rendering ─────────────────────────────────
const roleChips = (roles: readonly Role[]): string[] => {
  if (roles.length === 0) return [t("settings.ownerOnly")];
  if (roles === allRoles) return [t("settings.allRoles")];
  return roles.map((role) => t(`roles.${role}`));
};
</script>
