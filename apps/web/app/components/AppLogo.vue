<template>
  <NuxtLink to="/dashboard" class="flex min-w-0 items-center gap-3 rounded-xl" :aria-label="name">
    <img v-if="brand?.logo" :src="brand.logo" alt="" class="h-9 w-9 shrink-0 rounded-xl bg-white object-contain p-0.5" width="36" height="36">
    <img v-else src="/brand/logo.svg" alt="" class="h-9 w-9 shrink-0 rounded-xl" width="36" height="36">
    <span v-if="!collapsed" class="flex min-w-0 flex-col leading-tight">
      <span class="truncate text-sm font-bold text-highlighted">{{ name }}</span>
      <span class="truncate text-[11px] text-muted">{{ t("app.tagline") }}</span>
    </span>
  </NuxtLink>
</template>

<script setup lang="ts">
defineProps<{ collapsed?: boolean }>();

const { t } = useI18n();
const { data: brand } = useNuxtData<{ name: string; logo: string | null }>("brand");
const name = computed(() => brand.value?.name || t("app.name"));
</script>
