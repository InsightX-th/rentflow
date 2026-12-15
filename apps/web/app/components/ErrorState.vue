<template>
  <div
    class="flex flex-col items-center justify-center rounded-2xl border border-error/30 bg-error-50 px-6 py-12 text-center dark:bg-error-950/20"
  >
    <div class="flex h-12 w-12 items-center justify-center rounded-full bg-error-100 dark:bg-error-900/40">
      <UIcon name="solar:danger-triangle-linear" class="h-6 w-6 text-error" />
    </div>
    <p class="mt-4 text-sm font-semibold text-default">{{ t("common.loadError") }}</p>
    <p class="mt-1 max-w-md text-sm text-muted">{{ message || t("common.tryAgain") }}</p>
    <UButton
      class="mt-4"
      color="neutral"
      variant="outline"
      icon="solar:refresh-linear"
      @click="emit('retry')"
    >
      {{ t("common.retry") }}
    </UButton>
  </div>
</template>

<script setup lang="ts">
defineProps<{
  message?: string;
}>();

const emit = defineEmits<{ retry: [] }>();

const { t } = useI18n();
</script>
