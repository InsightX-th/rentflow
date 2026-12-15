<template>
  <UButton
    variant="ghost"
    color="neutral"
    size="sm"
    :icon="icon"
    :aria-label="t('theme.toggle')"
    :title="title"
    @click="toggle"
  />
</template>

<script setup lang="ts">
const colorMode = useColorMode();
const { t } = useI18n();

// The stored theme preference is only known on the client, so SSR and the
// first client paint would otherwise disagree (hydration mismatch). Render a
// stable "light" affordance until mounted, then reflect the real preference.
const isReady = ref(false);
onMounted(() => {
  isReady.value = true;
});

const isDark = computed(() => colorMode.value === "dark");
const icon = computed(() => (isReady.value && isDark.value ? "solar:sun-linear" : "solar:moon-linear"));
const title = computed(() =>
  isReady.value ? (isDark.value ? t("theme.light") : t("theme.dark")) : t("theme.dark"),
);

const toggle = () => {
  colorMode.preference = isDark.value ? "light" : "dark";
};
</script>
