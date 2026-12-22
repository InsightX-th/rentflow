<template>
  <div class="rounded-xl border p-3 text-sm" :class="removing ? 'border-error/60 bg-error/5' : 'border-primary/40 bg-primary/5'">
    <div class="mb-2 flex items-center gap-2">
      <UBadge :color="removing ? 'error' : 'primary'" variant="subtle">{{ verb }}</UBadge>
      <span class="min-w-0 truncate text-xs text-muted">{{ action.path.split("?")[0] }}</span>
    </div>
    <p class="mb-2 font-medium text-highlighted">{{ action.summary }}</p>
    <dl v-if="fields.length" class="mb-3 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
      <template v-for="[name, value] in fields" :key="name"><dt class="text-muted">{{ name }}</dt><dd class="break-words text-highlighted">{{ value }}</dd></template>
    </dl>
    <p v-if="action.state" class="text-xs font-medium" :class="action.state === 'done' ? 'text-success' : action.state === 'failed' ? 'text-error' : 'text-muted'">{{ stateText }}</p>
    <div v-else class="flex flex-wrap items-center gap-2">
      <UButton size="sm" :color="removing ? 'error' : 'primary'" :loading="busy === 'confirm'" :disabled="Boolean(busy)" @click="confirm">{{ armed ? "ยืนยันการลบอีกครั้ง" : "ยืนยัน" }}</UButton>
      <UButton size="sm" variant="outline" color="neutral" :loading="busy === 'reject'" :disabled="Boolean(busy)" @click="reject">ยกเลิก</UButton>
      <span class="text-xs text-muted">ยังไม่บันทึกจนกว่าจะกดยืนยัน</span>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { AssistantProposal } from "~/composables/useAssistant";

const action = defineModel<AssistantProposal>({ required: true });
const { busy, run } = useAction();

const removing = computed(() => action.value.method === "DELETE");
const verb = computed(() => ({ POST: "สร้าง", PUT: "แก้ไข", PATCH: "แก้ไข", DELETE: "ลบ" })[action.value.method] ?? action.value.method);
const stateText = computed(() => ({ done: "บันทึกแล้ว", rejected: "ยกเลิกแล้ว", failed: "ทำไม่สำเร็จ ถาม AI ใหม่ได้" })[action.value.state ?? "done"]);
/** Plain names and values, so people read what will be saved rather than raw JSON. */
const fields = computed(() => {
  const body = action.value.body;
  if (!body || typeof body !== "object") return [];
  return Object.entries(body as Record<string, unknown>).map(([name, value]) => [name, typeof value === "object" && value !== null ? JSON.stringify(value) : String(value)] as const);
});

/** A delete needs a second press, so one slip cannot remove anything. */
const armed = ref(false);
const confirm = async () => {
  if (removing.value && !armed.value) {
    armed.value = true;
    return;
  }
  const ok = await run("confirm", () => $fetch(`/api/proxy/assistant/actions/${action.value.id}/confirm`, { method: "POST" }), "บันทึกตามที่ยืนยันแล้ว");
  action.value = { ...action.value, state: ok ? "done" : "failed" };
  if (ok) await refreshNuxtData();
};
const reject = async () => {
  if (await run("reject", () => $fetch(`/api/proxy/assistant/actions/${action.value.id}/reject`, { method: "POST" }))) action.value = { ...action.value, state: "rejected" };
};
</script>
