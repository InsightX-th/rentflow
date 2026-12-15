<template>
  <div
    v-if="total > 0"
    class="flex flex-wrap items-center justify-between gap-3 border-t border-default px-1 pt-4"
  >
    <p class="text-xs text-muted">
      {{ t("common.showing") }} {{ from }}–{{ to }} {{ t("common.of") }} {{ total }}
      {{ t("common.items") }}
    </p>
    <div class="flex items-center gap-1">
      <UButton
        variant="ghost"
        color="neutral"
        size="sm"
        icon="solar:alt-arrow-left-linear"
        :disabled="!canPrev"
        :aria-label="t('common.page')"
        @click="go(page - 1)"
      />
      <span class="min-w-16 text-center text-xs font-medium text-toned tabular-nums">
        {{ page }} / {{ pageCount }}
      </span>
      <UButton
        variant="ghost"
        color="neutral"
        size="sm"
        icon="solar:alt-arrow-right-linear"
        :disabled="!canNext"
        :aria-label="t('common.page')"
        @click="go(page + 1)"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
const props = defineProps<{
  page: number;
  pageSize: number;
  total: number;
}>();

const emit = defineEmits<{ "update:page": [value: number] }>();

const { t } = useI18n();

const pageCount = computed(() => Math.max(1, Math.ceil(props.total / props.pageSize)));
const canPrev = computed(() => props.page > 1);
const canNext = computed(() => props.page < pageCount.value);
const from = computed(() => (props.page - 1) * props.pageSize + 1);
const to = computed(() => Math.min(props.page * props.pageSize, props.total));

const go = (next: number) => {
  if (next < 1 || next > pageCount.value || next === props.page) return;
  emit("update:page", next);
};
</script>
