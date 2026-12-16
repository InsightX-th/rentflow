<template>
  <UModal v-model:open="open" :title="customer ? t('customers.edit') : t('customers.create')">
    <template #body>
      <UForm :state="form" :schema="schema" class="space-y-4" @submit="onSubmit">
        <UAlert v-if="fault" :title="fault" color="error" variant="subtle" icon="solar:danger-triangle-linear" />
        <div class="grid gap-4 sm:grid-cols-2">
          <UFormField :label="t('customers.name')" name="name" required><UInput v-model="form.name" class="w-full" /></UFormField>
          <UFormField :label="t('customers.type')" name="type"><USelect v-model="form.type" :items="typeOptions" class="w-full" /></UFormField>
          <UFormField :label="t('customers.taxId')" name="taxId"><UInput v-model="form.taxId" class="w-full" /></UFormField>
          <UFormField :label="t('customers.contact')" name="contact"><UInput v-model="form.contact" class="w-full" /></UFormField>
          <UFormField :label="t('customers.email')" name="email"><UInput v-model="form.email" type="email" class="w-full" /></UFormField>
          <UFormField :label="t('customers.phone')" name="phone"><UInput v-model="form.phone" class="w-full" /></UFormField>
        </div>
        <UFormField :label="t('customers.address')" name="address"><UTextarea v-model="form.address" :rows="2" class="w-full" /></UFormField>
        <div class="grid gap-4 sm:grid-cols-2">
          <UFormField :label="t('customers.province')" name="province"><UInput v-model="form.province" class="w-full" /></UFormField>
          <UFormField label="กลุ่มลูกค้า" name="group"><UInput v-model="form.group" maxlength="100" class="w-full" /></UFormField>
        </div>
        <fieldset class="rounded-xl bg-muted p-4">
          <legend class="sr-only">ราคาและเครดิต</legend>
          <div class="grid gap-4 sm:grid-cols-3">
            <UFormField label="เครดิต (วัน)" name="creditDays"><NumberInput v-model="form.creditDays" min="0" max="365" step="1" class="w-full" /></UFormField>
            <UFormField label="วงเงิน (บาท)" name="creditLimit"><NumberInput v-model="form.creditLimit" min="0" step="0.01" class="w-full" /></UFormField>
            <UFormField label="ส่วนลดประจำ (%)" name="discountPercent"><NumberInput v-model="form.discountPercent" min="0" max="100" step="0.5" class="w-full" /></UFormField>
          </div>
          <p class="mt-2 text-xs text-muted">ส่วนลดใช้ตอนสร้างใบเสนอราคาจากโปรเจกต์ จำนวนวันเครดิตใช้กำหนดวันครบกำหนดใบแจ้งหนี้</p>
        </fieldset>
        <UFormField :label="t('customers.notes')" name="notes"><UTextarea v-model="form.notes" :rows="2" class="w-full" /></UFormField>
        <div class="flex justify-end gap-2">
          <UButton variant="outline" color="neutral" @click="open = false">{{ t("common.cancel") }}</UButton>
          <UButton type="submit" :loading="saving">{{ t("common.save") }}</UButton>
        </div>
      </UForm>
    </template>
  </UModal>
</template>

<script setup lang="ts">
import { isCleanText } from "@rentflow/shared";
import { z } from "zod";
import type { Customer } from "~/types/api";

const props = defineProps<{ customer?: Customer }>();
const emit = defineEmits<{ saved: [] }>();
const open = defineModel<boolean>("open", { default: false });
const { t } = useI18n();
const api = useApi();
const toast = useToast();

const optional = ["taxId", "contact", "email", "phone", "address", "province", "group", "notes"] as const;
const form = reactive({
  name: "", type: "COMPANY", taxId: "", contact: "", email: "", phone: "", address: "", province: "", group: "", notes: "",
  creditDays: "", creditLimit: "", discountPercent: "",
});
const saving = ref(false);
const fault = ref("");
watch(open, (isOpen) => {
  if (!isOpen) return;
  fault.value = "";
  const saved = props.customer;
  form.name = saved?.name ?? "";
  form.type = saved?.type ?? "COMPANY";
  for (const key of optional) form[key] = saved?.[key] ?? "";
  form.creditDays = saved?.creditDays ? String(saved.creditDays) : "";
  form.creditLimit = saved?.creditLimit ? String(Number(saved.creditLimit)) : "";
  form.discountPercent = Number(saved?.discountPercent) ? String(Number(saved?.discountPercent)) : "";
});

const schema = z.object({ name: z.string().min(1, t("validation.name")).refine(isCleanText, t("validation.badWords")) });
const typeOptions = [{ label: t("customers.COMPANY"), value: "COMPANY" }, { label: t("customers.PERSON"), value: "PERSON" }];

const onSubmit = async () => {
  saving.value = true;
  fault.value = "";
  try {
    const body = {
      name: form.name.trim(), type: form.type, ...Object.fromEntries(optional.map((key) => [key, form[key].trim() || null])),
      creditDays: Number(form.creditDays) || 0, creditLimit: Number(form.creditLimit) || null, discountPercent: Number(form.discountPercent) || 0,
    };
    await (props.customer ? api.updateCustomer(props.customer.id, body) : api.createCustomer(body));
    toast.add({ title: t("customers.saved"), color: "success", icon: "solar:check-circle-linear" });
    open.value = false;
    emit("saved");
  } catch (cause) {
    fault.value = apiError(cause);
  } finally {
    saving.value = false;
  }
};
</script>
