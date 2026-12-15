<template>
  <UModal :open="props.open" :title="isEdit ? t('catalog.edit') : t('catalog.create')" @update:open="emit('update:open', $event)">
    <template #body>
      <UForm :state="form" :schema="schema" class="space-y-4" @submit="onSubmit">
        <UAlert v-if="formError" :title="formError" color="error" variant="subtle" icon="solar:danger-triangle-linear" />

        <div class="grid gap-4 sm:grid-cols-2">
          <UFormField :label="t('catalog.sku')" name="sku" required>
            <UInput v-model="form.sku" class="w-full" />
          </UFormField>
          <UFormField :label="t('catalog.name')" name="name" required>
            <UInput v-model="form.name" class="w-full" />
          </UFormField>
        </div>

        <div class="grid gap-4 sm:grid-cols-2">
          <UFormField :label="t('catalog.brand')" name="brand" required>
            <UInput v-model="form.brand" class="w-full" />
          </UFormField>
          <UFormField :label="t('catalog.model')" name="model" required>
            <UInput v-model="form.model" class="w-full" />
          </UFormField>
        </div>

        <div class="grid gap-4 sm:grid-cols-2">
          <UFormField :label="t('catalog.category')" name="category" required>
            <UInput v-model="form.category" class="w-full" placeholder="speaker, microphone, led-wall" />
          </UFormField>
          <UFormField :label="t('catalog.totalQty')" name="totalQty">
            <UInput v-model="form.totalQty" type="number" min="0" class="w-full" />
          </UFormField>
        </div>

        <div class="grid gap-4 sm:grid-cols-3">
          <UFormField :label="t('catalog.dailyRate')" name="dailyRate" required :hint="t('common.thb')">
            <UInput v-model="form.dailyRate" type="number" min="0" class="w-full" />
          </UFormField>
          <UFormField :label="t('catalog.weeklyRate')" name="weeklyRate" :hint="t('common.thb')">
            <UInput v-model="form.weeklyRate" type="number" min="0" class="w-full" />
          </UFormField>
          <UFormField :label="t('catalog.monthlyRate')" name="monthlyRate" :hint="t('common.thb')">
            <UInput v-model="form.monthlyRate" type="number" min="0" class="w-full" />
          </UFormField>
        </div>

        <UFormField :label="t('catalog.description')" name="description">
          <UTextarea v-model="form.description" :rows="2" class="w-full" />
        </UFormField>

        <div class="flex justify-end gap-2">
          <UButton variant="outline" color="neutral" @click="emit('update:open', false)">
            {{ t("common.cancel") }}
          </UButton>
          <UButton type="submit" color="primary" :loading="saving">
            {{ t("common.save") }}
          </UButton>
        </div>
      </UForm>
    </template>
  </UModal>
</template>

<script setup lang="ts">
import { isCleanText } from "@rentflow/shared";
import { z } from "zod";
import type { Equipment } from "~/types/api";

const props = defineProps<{
  open: boolean;
  /** Equipment to edit, or null/undefined to create a new one. */
  equipment?: Equipment | null;
}>();

const emit = defineEmits<{
  "update:open": [value: boolean];
  saved: [];
}>();

const { t } = useI18n();
const api = useApi();
const toast = useToast();

const isEdit = computed(() => Boolean(props.equipment));

const emptyForm = () => ({
  sku: "",
  name: "",
  brand: "",
  model: "",
  category: "",
  dailyRate: "",
  weeklyRate: "",
  monthlyRate: "",
  totalQty: "",
  description: "",
});
const form = reactive(emptyForm());

const schema = z.object({
  sku: z.string().min(1, t("validation.sku")),
  name: z.string().min(1, t("validation.name")).refine(isCleanText, t("validation.badWords")),
  brand: z.string().min(1, t("validation.brand")),
  model: z.string().min(1, t("validation.model")),
  category: z.string().min(1, t("validation.category")),
  dailyRate: z.string().min(1, t("validation.dailyRate")),
});

// Reset/populate the form each time the modal opens.
watch(
  () => props.open,
  (isOpen) => {
    if (!isOpen) return;
    formError.value = "";
    const e = props.equipment;
    if (e) {
      Object.assign(form, {
        sku: e.sku,
        name: e.name,
        brand: e.brand,
        model: e.model,
        category: e.category,
        dailyRate: String(e.dailyRate ?? ""),
        weeklyRate: e.weeklyRate != null ? String(e.weeklyRate) : "",
        monthlyRate: e.monthlyRate != null ? String(e.monthlyRate) : "",
        totalQty: String(e.totalQty ?? ""),
        description: e.description ?? "",
      });
    } else {
      Object.assign(form, emptyForm());
    }
  },
  { immediate: true },
);

const saving = ref(false);
const formError = ref("");

const errorMessage = (err: unknown): string => {
  const d = (err as { data?: { message?: string | string[] } })?.data;
  const message = Array.isArray(d?.message) ? d.message[0] : d?.message;
  return message || t("common.error");
};

const onSubmit = async () => {
  formError.value = "";
  saving.value = true;
  try {
    const body: Record<string, unknown> = {
      sku: form.sku.trim(),
      name: form.name.trim(),
      brand: form.brand.trim(),
      model: form.model.trim(),
      category: form.category.trim(),
      dailyRate: Number(form.dailyRate),
    };
    if (form.weeklyRate !== "") body.weeklyRate = Number(form.weeklyRate);
    if (form.monthlyRate !== "") body.monthlyRate = Number(form.monthlyRate);
    if (form.totalQty !== "") body.totalQty = Number(form.totalQty);
    if (form.description.trim()) body.description = form.description.trim();

    if (props.equipment) {
      await api.updateEquipment(props.equipment.id, body);
    } else {
      await api.createEquipment(body);
    }
    toast.add({ title: t("catalog.saved"), color: "success", icon: "solar:check-circle-linear" });
    emit("update:open", false);
    emit("saved");
  } catch (err) {
    formError.value = errorMessage(err);
  } finally {
    saving.value = false;
  }
};
</script>
