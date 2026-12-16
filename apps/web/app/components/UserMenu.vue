<template>
  <UDropdownMenu :items="items" :content="{ align: 'end' }" :ui="{ content: 'w-60' }">
    <button type="button" class="flex min-h-11 items-center gap-2 rounded-xl px-1.5 hover:bg-muted" aria-label="เมนูผู้ใช้">
      <span class="grid size-8 shrink-0 place-items-center rounded-full bg-primary text-xs font-semibold text-white">{{ initials }}</span>
      <span class="hidden min-w-0 flex-col items-start leading-tight xl:flex">
        <span class="max-w-36 truncate text-xs font-semibold text-highlighted">{{ user?.name }}</span>
        <span class="max-w-36 truncate text-xs text-muted">{{ roleLabel }}</span>
      </span>
      <UIcon name="solar:alt-arrow-down-linear" class="hidden size-3.5 text-dimmed xl:block" />
    </button>
  </UDropdownMenu>
</template>

<script setup lang="ts">
import type { DropdownMenuItem } from "@nuxt/ui";

const { user, logout } = useAuth();
const { t, locale, toggleLocale } = useI18n();
const colorMode = useColorMode();
const router = useRouter();
const mailPreferences = useState("mail-preferences", () => false);

const roleLabel = computed(() => user.value ? t(`roles.${user.value.role}`) : "");
const initials = computed(() => (user.value?.name.trim().split(/\s+/).slice(0, 2).map((part) => [...part].find((char) => !/[เแโใไ]/.test(char)) ?? "").join("")) || "?");

const onLogout = async () => {
  await logout();
  await router.push("/login");
};

const theme = (label: string, value: string, icon: string): DropdownMenuItem => ({
  label, icon, type: "checkbox", checked: colorMode.preference === value,
  onSelect: () => { colorMode.preference = value; },
});

const items = computed<DropdownMenuItem[][]>(() => [
  [{ type: "label", label: user.value?.name ?? "" }, { type: "label", label: roleLabel.value }],
  [
    theme(t("theme.light"), "light", "solar:sun-2-linear"),
    theme(t("theme.dark"), "dark", "solar:moon-linear"),
    theme("ตามระบบ", "system", "solar:monitor-linear"),
  ],
  [{ label: "แจ้งเตือนทางอีเมล", icon: "solar:letter-linear", onSelect: () => { mailPreferences.value = true; } }],
  [{ label: locale.value === "th" ? "English" : "ภาษาไทย", icon: "solar:global-linear", onSelect: toggleLocale }],
  [{ label: t("auth.logout"), icon: "solar:logout-2-linear", color: "error", onSelect: onLogout }],
]);
</script>
