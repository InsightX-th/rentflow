<template>
  <UDropdownMenu
    :items="[
      [
        {
          label: t('common.logout'),
          icon: 'solar:logout-2-linear',
          color: 'error',
          onSelect: onLogout,
        },
      ],
    ]"
  >
    <button
      type="button"
      class="flex items-center gap-2.5 rounded-xl px-2 py-1.5 transition-colors hover:bg-muted outline-none"
      :aria-label="user?.name"
    >
      <UAvatar
        :alt="user?.name || ''"
        size="sm"
        class="bg-primary-soft font-semibold text-primary"
      >
        {{ initials }}
      </UAvatar>
      <span class="hidden min-w-0 flex-col items-start leading-tight md:flex">
        <span class="max-w-[140px] truncate text-xs font-semibold text-default">
          {{ user?.name }}
        </span>
        <span class="max-w-[140px] truncate text-[10px] text-muted">{{ roleLabel }}</span>
      </span>
      <UIcon name="solar:alt-arrow-down-linear" class="hidden h-3.5 w-3.5 text-dimmed md:block" />
    </button>
  </UDropdownMenu>
</template>

<script setup lang="ts">
const { user, logout } = useAuth();
const { t } = useI18n();
const router = useRouter();

const loggingOut = ref(false);

const roleLabel = computed(() => {
  const role = user.value?.role;
  return role ? t(`roles.${role}`) : "";
});

const initials = computed(() => {
  const name = user.value?.name?.trim();
  if (!name) return "?";
  const parts = name.split(/\s+/);
  return (parts[0]?.[0] ?? "") + (parts[1]?.[0] ?? "");
});

const onLogout = async () => {
  loggingOut.value = true;
  await logout();
  loggingOut.value = false;
  router.push("/login");
};
</script>
