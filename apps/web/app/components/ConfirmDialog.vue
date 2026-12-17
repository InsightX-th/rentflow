<template>
  <UModal :open="open" :title="title" :ui="{ content: 'sm:max-w-lg' }" @update:open="(v) => !v && onCancel()">
    <template #body>
      <p class="text-sm text-muted">{{ message || t("common.deleteConfirm") }}</p>
    </template>
    <template #footer>
      <div class="flex justify-end gap-2">
        <UButton variant="outline" color="neutral" :disabled="loading" @click="onCancel">
          {{ t("common.cancel") }}
        </UButton>
        <UButton color="error" :loading="loading" @click="emit('confirm')">
          {{ t("common.delete") }}
        </UButton>
      </div>
    </template>
  </UModal>
</template>

<script setup lang="ts">
const props = defineProps<{
  open: boolean;
  title: string;
  message?: string;
  loading?: boolean;
}>();

const emit = defineEmits<{ confirm: []; cancel: [] }>();

const { t } = useI18n();

const onCancel = () => {
  if (props.loading) return;
  emit("cancel");
};
</script>
