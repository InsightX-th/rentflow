<template>
  <NuxtLink to="/dashboard" class="flex items-center gap-3 outline-none">
    <img src="/brand/logo.svg" alt="" class="h-9 w-9 shrink-0 rounded-xl" width="36" height="36" />
    <span v-if="!collapsed" class="flex min-w-0 flex-col leading-tight">
      <span class="truncate text-sm font-bold text-default">{{ t("app.name") }}</span>
      <span class="truncate text-[11px] text-muted">{{ t("app.tagline") }}</span>
    </span>
  </NuxtLink>
</template>

<script setup lang="ts">
defineProps<{ collapsed?: boolean }>();

const { t } = useI18n();
</script>
