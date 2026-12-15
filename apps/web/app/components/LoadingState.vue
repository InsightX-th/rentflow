<template>
  <div class="space-y-3" role="status" :aria-label="t('common.loading')">
    <USkeleton v-for="n in rows" :key="n" class="h-14 w-full rounded-xl" />
  </div>
</template>

<script setup lang="ts">
withDefaults(
  defineProps<{
    /** Number of skeleton rows to show. */
    rows?: number;
  }>(),
  { rows: 4 },
);

const { t } = useI18n();
</script>
