<template>
  <div
    class="flex flex-col items-center justify-center rounded-2xl border border-dashed border-default bg-elevated/50 px-6 py-14 text-center"
  >
    <div class="flex h-12 w-12 items-center justify-center rounded-full bg-muted">
      <UIcon :name="icon || 'solar:inbox-linear'" class="h-6 w-6 text-dimmed" />
    </div>
    <p class="mt-4 text-sm font-semibold text-default">{{ title || t("common.empty") }}</p>
    <p v-if="description" class="mt-1 max-w-sm text-sm text-muted">{{ description }}</p>
    <div class="mt-4">
      <slot />
    </div>
  </div>
</template>

<script setup lang="ts">
defineProps<{
  title?: string;
  description?: string;
  icon?: string;
}>();

const { t } = useI18n();
</script>
