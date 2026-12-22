<template>
  <div class="panel space-y-5 p-6">
    <div class="flex items-center gap-3">
      <span class="grid size-11 shrink-0 place-items-center rounded-xl bg-primary-soft text-primary"><UIcon name="solar:plug-circle-linear" class="size-6" /></span>
      <div class="min-w-0"><h1 class="text-lg font-semibold text-highlighted">เชื่อมต่อแอปกับ RentFlow</h1><p class="text-sm text-muted">ในชื่อ {{ user?.name }}</p></div>
    </div>

    <ErrorState v-if="error" :message="apiError(error, 'คำขอนี้หมดอายุหรือใช้ไปแล้ว ให้เชื่อมต่อใหม่จากโปรแกรมของคุณ')" @retry="refresh()" />
    <template v-else-if="request">
      <p class="text-highlighted"><strong>{{ request.clientName }}</strong> ขอใช้ RentFlow แทนคุณ</p>
      <dl class="space-y-1 rounded-xl bg-muted p-3 text-sm">
        <div class="flex justify-between gap-3"><dt class="text-muted">จะพากลับไปที่</dt><dd class="font-mono text-highlighted">{{ request.redirectHost }}</dd></div>
      </dl>
      <UAlert v-if="!request.local" color="warning" variant="subtle" icon="solar:shield-warning-linear" title="แอปนี้ไม่ได้อยู่บนเครื่องของคุณ" description="Claude Code และ Codex พากลับไปที่ localhost เสมอ ถ้าคุณไม่ได้เริ่มเชื่อมต่อเอง ให้กดปฏิเสธ" />

      <URadioGroup v-model="scope" legend="ให้แอปนี้ทำอะไรได้" :items="scopes" :ui="{ item: 'rounded-xl border border-default p-3' }" />
      <p class="text-sm text-muted">ทำได้ไม่เกินสิทธิ์ของบัญชีคุณ และไม่แตะผู้ใช้ สิทธิ์ ข้อมูลบริษัท หรือการตั้งค่าระบบ เพิกถอนได้ทุกเมื่อที่เมนูผู้ใช้ “แอปที่เชื่อมต่อ”</p>

      <div class="flex flex-wrap justify-end gap-2">
        <UButton variant="outline" color="neutral" :loading="busy === 'deny'" :disabled="Boolean(busy)" @click="decide('deny')">ปฏิเสธ</UButton>
        <UButton icon="solar:check-circle-linear" :loading="busy === 'approve'" :disabled="Boolean(busy)" @click="decide('approve')">อนุญาต</UButton>
      </div>
    </template>
    <p v-else role="status" class="py-6 text-center text-sm text-muted">กำลังโหลด…</p>
  </div>
</template>

<script setup lang="ts">
interface Pending { id: string; clientName: string; redirectHost: string; local: boolean; scope: "read" | "write" }
definePageMeta({ layout: "auth" });

const route = useRoute();
const { user } = useAuth();
const { busy, run } = useAction();
const id = computed(() => typeof route.query.request === "string" ? route.query.request : "");
const { data: request, error, refresh } = await useFetch<Pending>(() => `/api/proxy/me/oauth/requests/${encodeURIComponent(id.value)}`, { key: "oauth-request" });

const scopes = [
  { value: "read", label: "อ่านอย่างเดียว", description: "ดูข้อมูลที่บัญชีนี้เห็นได้ แต่สร้าง แก้ หรือลบอะไรไม่ได้" },
  { value: "write", label: "อ่านและแก้ไข", description: "สร้าง แก้ และลบข้อมูลได้เท่าที่บัญชีนี้ทำได้ ทุกครั้งที่แก้จะบันทึกในประวัติ" },
];
const scope = ref<"read" | "write">("read");
watch(request, (value) => { if (value) scope.value = value.scope; }, { immediate: true });

const decide = async (choice: "approve" | "deny") => {
  let target = "";
  const done = await run(choice, async () => {
    target = (await $fetch<{ redirect: string }>(`/api/proxy/me/oauth/requests/${encodeURIComponent(id.value)}/${choice}`, {
      method: "POST", body: choice === "approve" ? { scope: scope.value } : {},
    })).redirect;
  }, choice === "approve" ? "อนุญาตแล้ว กลับไปที่โปรแกรมของคุณได้เลย" : "ปฏิเสธแล้ว");
  // The app's own address (often http://localhost) is outside this site, so leave it to the browser.
  if (done && target) await navigateTo(target, { external: true });
};
</script>
