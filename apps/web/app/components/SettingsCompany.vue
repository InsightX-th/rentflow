<template>
  <section class="panel mx-auto max-w-3xl">
    <div class="border-b border-default p-4 sm:px-6">
      <h2 class="font-semibold text-highlighted">ข้อมูลบริษัท</h2>
      <p class="text-sm text-muted">ใช้ในหัวเอกสาร ใบเสนอราคา สัญญา ใบแจ้งหนี้ ใบเสร็จ และฉลากอุปกรณ์</p>
    </div>
    <ErrorState v-if="error" message="โหลดข้อมูลบริษัทไม่สำเร็จ" class="m-4" @retry="refresh()" />
    <UForm v-else :state="form" :schema="schema" @submit="save">
      <div class="grid gap-4 p-4 sm:grid-cols-2 sm:p-6">
        <div class="flex items-center gap-4 sm:col-span-2">
          <span class="grid size-20 shrink-0 place-items-center overflow-hidden rounded-xl border border-default bg-white">
            <img v-if="form.logo" :src="form.logo" alt="โลโก้บริษัท" class="max-h-full max-w-full object-contain">
            <UIcon v-else name="solar:gallery-linear" class="size-8 text-slate-400" />
          </span>
          <div>
            <div class="flex flex-wrap gap-2">
              <UButton type="button" variant="outline" color="neutral" icon="solar:upload-linear" @click="choose(form, 350)">เลือกโลโก้</UButton>
              <UButton v-if="form.logo" type="button" variant="ghost" color="error" @click="form.logo = null">ลบโลโก้</UButton>
            </div>
            <p class="mt-1 text-xs text-muted">PNG, JPEG, WebP, AVIF หรือ SVG ไม่เกิน 350 KB</p>
            <input ref="picker" type="file" :accept="imageTypes.join()" class="hidden" @change="pickLogo">
          </div>
        </div>
        <UFormField label="ชื่อบริษัท (ไทย)" name="nameTh"><UInput v-model="form.nameTh" maxlength="200" class="w-full" /></UFormField>
        <UFormField label="ชื่อบริษัท (อังกฤษ)" name="nameEn"><UInput v-model="form.nameEn" maxlength="200" class="w-full" /></UFormField>
        <UFormField label="เลขประจำตัวผู้เสียภาษี" name="taxId"><UInput v-model="form.taxId" inputmode="numeric" maxlength="13" class="w-full" /></UFormField>
        <UFormField label="สาขา" name="branch"><UInput v-model="form.branch" maxlength="100" placeholder="สำนักงานใหญ่" class="w-full" /></UFormField>
        <UFormField label="ที่อยู่" name="address" class="sm:col-span-2"><UTextarea v-model="form.address" maxlength="500" :rows="3" class="w-full" /></UFormField>
        <UFormField label="โทรศัพท์" name="phone"><UInput v-model="form.phone" type="tel" maxlength="50" class="w-full" /></UFormField>
        <UFormField label="อีเมล" name="email"><UInput v-model="form.email" type="email" maxlength="254" class="w-full" /></UFormField>
        <UFormField label="เว็บไซต์" name="website" class="sm:col-span-2"><UInput v-model="form.website" maxlength="200" class="w-full" /></UFormField>
        <fieldset class="space-y-3 sm:col-span-2">
          <legend class="text-sm font-medium">บัญชีธนาคารสำหรับรับชำระ <span class="font-normal text-muted">(สูงสุด 3 บัญชี · โลโก้ธนาคารไม่เกิน 50 KB)</span></legend>
          <div v-for="(bank, index) in form.banks" :key="index" class="flex flex-wrap items-start gap-2 sm:flex-nowrap">
            <button type="button" class="grid size-10 shrink-0 place-items-center overflow-hidden rounded-lg border border-default bg-white" :aria-label="`เลือกโลโก้ธนาคาร ${bank.name}`" title="เลือกโลโก้ธนาคาร" @click="choose(bank, 50)">
              <img v-if="bank.logo" :src="bank.logo" alt="" class="size-full object-contain">
              <UIcon v-else name="solar:gallery-add-linear" class="size-5 text-slate-500" />
            </button>
            <UFormField :name="`banks.${index}.name`" class="min-w-40 flex-1"><UInput v-model="bank.name" maxlength="100" placeholder="ชื่อธนาคาร" aria-label="ชื่อธนาคาร" class="w-full" /></UFormField>
            <UFormField :name="`banks.${index}.account`" class="min-w-40 flex-1"><UInput v-model="bank.account" maxlength="60" placeholder="เลขที่บัญชี" aria-label="เลขที่บัญชี" class="w-full" /></UFormField>
            <UButton type="button" variant="ghost" color="error" icon="solar:trash-bin-minimalistic-linear" aria-label="ลบบัญชีนี้" class="self-start" @click="form.banks.splice(index, 1)" />
          </div>
          <UButton v-if="form.banks.length < 3" type="button" variant="soft" icon="solar:add-circle-linear" @click="form.banks.push({ name: '', account: '', logo: null })">เพิ่มบัญชี</UButton>
        </fieldset>
        <UAlert v-if="fault" color="error" :title="fault" class="sm:col-span-2" />
      </div>
      <div class="flex justify-end gap-2 border-t border-default p-4 sm:px-6">
        <UButton type="button" variant="ghost" color="neutral" @click="reset">ยกเลิกการแก้ไข</UButton>
        <UButton type="submit" :loading="saving">บันทึก</UButton>
      </div>
    </UForm>
  </section>
</template>

<script setup lang="ts">
import { isCleanText } from "@rentflow/shared";
import { z } from "zod";

interface Company {
  nameTh: string; nameEn: string; taxId: string; branch: string; address: string; phone: string; email: string; website: string;
  logo: string | null; banks: { name: string; account: string; logo: string | null }[];
}

const toast = useToast();
const { data, error, refresh } = await useFetch<Company>("/api/proxy/company");

const fromServer = (): Company => ({
  nameTh: data.value?.nameTh ?? "", nameEn: data.value?.nameEn ?? "", taxId: data.value?.taxId ?? "", branch: data.value?.branch ?? "",
  address: data.value?.address ?? "", phone: data.value?.phone ?? "", email: data.value?.email ?? "", website: data.value?.website ?? "",
  logo: data.value?.logo ?? null, banks: (data.value?.banks ?? []).map((bank) => ({ ...bank })),
});
const form = reactive(fromServer());
const reset = () => { Object.assign(form, fromServer()); };

const clean = () => z.string().refine(isCleanText, "มีคำที่ไม่เหมาะสม กรุณาแก้ไข");
const schema = z.object({
  nameTh: clean(), nameEn: clean(), branch: clean(), address: clean(),
  taxId: z.string().regex(/^(\d{13})?$/, "เลขประจำตัวผู้เสียภาษีต้องเป็นตัวเลข 13 หลัก"),
  email: z.union([z.literal(""), z.string().email("รูปแบบอีเมลไม่ถูกต้อง")]),
  banks: z.array(z.object({ name: z.string().trim().min(1, "กรุณากรอกชื่อธนาคาร"), account: z.string().trim().min(1, "กรุณากรอกเลขที่บัญชี") })),
});

const picker = ref<HTMLInputElement>();
const fault = ref("");
const imageTypes = ["image/png", "image/jpeg", "image/webp", "image/avif", "image/svg+xml"];
/** One hidden file input serves the company logo and every bank logo. */
let target: { logo: string | null } = form;
const limit = ref(350);
const choose = (item: { logo: string | null }, kilobytes: number) => {
  target = item;
  limit.value = kilobytes;
  picker.value?.click();
};
const pickLogo = (event: Event) => {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = "";
  if (!file) return;
  if (!imageTypes.includes(file.type) || file.size > limit.value * 1024) {
    fault.value = `โลโก้ต้องเป็นไฟล์ PNG, JPEG, WebP, AVIF หรือ SVG ไม่เกิน ${limit.value} KB`;
    return;
  }
  fault.value = "";
  const item = target;
  const reader = new FileReader();
  reader.onload = () => { item.logo = String(reader.result); };
  reader.readAsDataURL(file);
};

const saving = ref(false);
const save = async () => {
  saving.value = true;
  fault.value = "";
  try {
    await $fetch("/api/proxy/company", { method: "PUT", body: { ...form } });
    await Promise.all([refresh(), refreshNuxtData("brand")]);
    reset();
    toast.add({ title: "บันทึกข้อมูลบริษัทแล้ว", color: "success" });
  } catch (cause) {
    const message = (cause as { data?: { message?: string | string[] } }).data?.message;
    fault.value = (Array.isArray(message) ? message[0] : message) ?? "บันทึกไม่สำเร็จ กรุณาลองใหม่";
  } finally {
    saving.value = false;
  }
};
</script>
