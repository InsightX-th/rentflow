<template>
  <section class="space-y-4">
    <ErrorState v-if="error" message="โหลดการตั้งค่าอีเมลไม่สำเร็จ" @retry="refresh()" />
    <form v-else-if="data" class="panel" @submit.prevent="save">
      <div class="flex items-start gap-3 border-b border-default p-4 sm:px-6">
        <span class="grid size-10 shrink-0 place-items-center rounded-xl bg-primary-soft text-primary"><UIcon name="solar:letter-linear" class="size-5" /></span>
        <div class="min-w-0 flex-1"><h2 class="font-semibold text-highlighted">แจ้งเตือนทางอีเมล</h2><p class="text-sm text-muted">ส่งผ่าน Resend · เรื่องด่วนส่งทันที เรื่องอื่นรวมเป็นสรุปวันละฉบับตอน 08:00</p></div>
        <USwitch v-model="form.enabled" :label="form.enabled ? 'เปิดใช้งาน' : 'ปิดใช้งาน'" aria-label="เปิดใช้งานการแจ้งเตือนทางอีเมล" class="shrink-0" />
      </div>
      <div class="space-y-5 p-4 sm:px-6">
        <UAlert v-if="data.lastError" color="error" variant="subtle" icon="solar:danger-triangle-linear" title="ส่งครั้งล่าสุดไม่สำเร็จ" :description="`${data.lastError} · ${formatDateTime(data.lastErrorAt)}`" />
        <p v-else-if="data.lastSentAt" class="flex items-center gap-2 text-sm text-success"><UIcon name="solar:check-circle-linear" class="size-5" />ส่งสำเร็จล่าสุด {{ formatDateTime(data.lastSentAt) }}</p>
        <div class="grid gap-4 sm:grid-cols-2">
          <UFormField label="คีย์ API ของ Resend" name="apiKey" :help="data.hasKey ? 'บันทึกคีย์ไว้แล้ว เว้นว่างไว้เพื่อใช้คีย์เดิม' : 'สร้างได้ที่ resend.com/api-keys เลือกสิทธิ์ Sending access ก็พอ'" class="sm:col-span-2"><UInput v-model="form.apiKey" type="password" autocomplete="new-password" maxlength="200" :placeholder="data.hasKey ? '••••••••' : 're_…'" class="w-full" /></UFormField>
          <UFormField label="ชื่อผู้ส่ง" name="senderName"><UInput v-model="form.senderName" maxlength="80" placeholder="RentFlow" class="w-full" /></UFormField>
          <UFormField label="อีเมลผู้ส่ง" name="senderEmail" help="ต้องเป็นโดเมนที่ยืนยันแล้วใน Resend ถ้ายังไม่มี ใช้ onboarding@resend.dev ทดสอบได้ แต่จะส่งถึงเฉพาะอีเมลเจ้าของบัญชี Resend"><UInput v-model="form.senderEmail" type="email" maxlength="254" placeholder="noreply@your-domain.com" class="w-full" /></UFormField>
          <UFormField label="ที่อยู่เว็บ" name="siteUrl" help="ใช้ทำลิงก์ในอีเมล" class="sm:col-span-2"><UInput v-model="form.siteUrl" inputmode="url" maxlength="200" class="w-full" /></UFormField>
        </div>
        <UAlert v-if="onlyHere" color="warning" variant="subtle" icon="solar:link-linear" title="ลิงก์ในอีเมลจะเปิดได้เฉพาะเครื่องนี้" description="เปลี่ยนเป็นที่อยู่จริงเมื่อนำเว็บขึ้น server แล้ว" />
        <p class="rounded-xl bg-muted p-4 text-sm">ผู้รับตอนนี้ <b>{{ data.recipients }} คน</b><template v-if="data.unreachable"> · อีก {{ data.unreachable }} คนเปิดรับไว้ แต่อีเมลไม่ใช่อีเมลจริง ระบบจะไม่ส่งให้</template><span class="block text-muted">เจ้าของระบบได้รับเป็นค่าเริ่มต้น คนอื่นเปิดเองได้ที่เมนูชื่อผู้ใช้ &gt; แจ้งเตือนทางอีเมล แต่ละคนได้เฉพาะเรื่องที่มีสิทธิ์ดู ชื่อลูกค้าและยอดเงินในแจ้งเตือนจะถูกส่งผ่าน Resend</span></p>
      </div>
      <div class="flex flex-wrap justify-end gap-2 border-t border-default p-4 sm:px-6">
        <UButton variant="soft" color="neutral" class="sm:mr-auto" icon="solar:user-id-linear" @click="preferences = true">อีเมลที่ฉันรับแจ้งเตือน</UButton>
        <UButton variant="soft" icon="solar:plain-linear" :disabled="!data.hasKey || dirty" :loading="busy === 'test'" :title="dirty ? 'บันทึกก่อนส่งทดสอบ' : undefined" @click="test">ส่งอีเมลทดสอบ</UButton>
        <UButton type="submit" :loading="busy === 'save'">บันทึกการตั้งค่าอีเมล</UButton>
      </div>
    </form>
  </section>
</template>

<script setup lang="ts">
interface Saved {
  enabled: boolean; hasKey: boolean; senderName: string; senderEmail: string; siteUrl: string;
  lastSentAt: string | null; lastError: string | null; lastErrorAt: string | null; recipients: number; unreachable: number;
}
const { formatDateTime } = useFormat();
const { busy, run } = useAction();
const toast = useToast();
const preferences = useState("mail-preferences", () => false);
const { data, error, refresh } = await useFetch<Saved>("/api/proxy/mail-settings");
// The owner may have changed their own address in the dialog.
watch(preferences, (isOpen) => { if (!isOpen) void refresh(); });

const form = reactive({ enabled: false, apiKey: "", senderName: "", senderEmail: "", siteUrl: "" });
const fill = () => {
  if (!data.value) return;
  const { enabled, senderName, senderEmail, siteUrl } = data.value;
  Object.assign(form, { enabled, senderName, senderEmail, siteUrl, apiKey: "" });
};
fill();
const dirty = computed(() => Boolean(form.apiKey) || (["enabled", "senderName", "senderEmail", "siteUrl"] as const).some((key) => form[key] !== data.value?.[key]));
const onlyHere = computed(() => /^https?:\/\/(localhost|127\.|\[::1\])/.test(form.siteUrl));

const save = async () => {
  if (!await run("save", () => $fetch("/api/proxy/mail-settings", { method: "PUT", body: { ...form, apiKey: form.apiKey.trim(), senderEmail: form.senderEmail.trim(), siteUrl: form.siteUrl.trim() } }), "บันทึกการตั้งค่าอีเมลแล้ว")) return;
  await refresh();
  fill();
};
const test = async () => {
  await run("test", async () => {
    const { to } = await $fetch<{ to: string }>("/api/proxy/mail-settings/test", { method: "POST" });
    toast.add({ title: `ส่งอีเมลทดสอบไปที่ ${to} แล้ว`, color: "success" });
  });
  await refresh();
};
</script>
