<template>
  <section class="flex h-full min-h-0 flex-1 flex-col" aria-label="ผู้ช่วย AI">
    <header class="flex h-14 shrink-0 items-center gap-2 border-b border-default px-4 lg:h-16">
      <UIcon name="solar:magic-stick-3-linear" class="size-5 shrink-0 text-primary" />
      <div class="min-w-0 flex-1"><h2 class="truncate font-semibold text-highlighted">ผู้ช่วย AI</h2><p v-if="data?.name" class="truncate text-xs text-muted">{{ data.name }}</p></div>
      <UButton v-if="turns.length" variant="ghost" color="neutral" icon="solar:pen-new-square-linear" aria-label="เริ่มบทสนทนาใหม่" :disabled="waiting" @click="turns = []; fault = ''" />
      <UButton v-if="user?.role === 'OWNER'" to="/settings?tab=assistant" variant="ghost" color="neutral" icon="solar:settings-linear" aria-label="ตั้งค่าผู้ช่วย AI" />
      <UButton variant="ghost" color="neutral" icon="solar:close-circle-linear" aria-label="ปิดผู้ช่วย AI" @click="open = false" />
    </header>

    <p v-if="!data" class="p-6 text-center text-sm text-muted">กำลังโหลด…</p>
    <EmptyState v-else-if="!data.models.length" class="m-4" title="ยังไม่ได้เชื่อมต่อ AI" :description="user?.role === 'OWNER' ? 'ใส่ที่อยู่ของ Local AI และเลือกโมเดลในหน้าตั้งค่า' : 'ให้เจ้าของระบบตั้งค่าก่อนใช้งาน'">
      <UButton v-if="user?.role === 'OWNER'" to="/settings?tab=assistant" icon="solar:settings-linear">ตั้งค่าผู้ช่วย AI</UButton>
    </EmptyState>
    <template v-else>
      <div ref="scroller" class="min-h-0 flex-1 space-y-4 overflow-y-auto p-4" role="log" aria-label="บทสนทนา">
        <div v-if="!turns.length" class="grid h-full content-center gap-3">
          <p class="text-center text-sm text-muted">ลองถาม</p>
          <button v-for="example in examples" :key="example" type="button" class="rounded-xl border border-default bg-muted px-4 py-3 text-left text-sm hover:border-accented" @click="ask(example)">{{ example }}</button>
        </div>
        <div v-for="(turn, index) in turns" :key="index" class="flex flex-col gap-2" :class="turn.role === 'user' && 'items-end'">
          <p v-if="turn.content" class="max-w-[90%] whitespace-pre-wrap break-words rounded-2xl px-4 py-2.5 text-sm leading-relaxed" :class="turn.role === 'user' ? 'rounded-br-md bg-primary text-white' : 'rounded-bl-md bg-elevated'">{{ turn.content }}</p>
          <AssistantActionCard v-for="(_, at) in turn.actions ?? []" :key="turn.actions?.[at]?.id" v-model="turn.actions![at]!" class="max-w-[90%]" />
        </div>
        <p v-if="waiting" class="flex items-center gap-2 text-sm text-muted" role="status"><UIcon name="solar:refresh-linear" class="size-4 animate-spin" />กำลังค้นข้อมูลและคิดคำตอบ…</p>
        <UAlert v-if="fault" color="error" variant="subtle" :title="fault" :actions="[{ label: 'ลองอีกครั้ง', onClick: () => { void send(); } }]" />
      </div>
      <div v-if="data.skills.length" class="flex flex-wrap items-center gap-2 border-t border-default px-3 pt-3">
        <UDropdownMenu :items="skillItems" :content="{ side: 'top', align: 'start' }" :ui="{ content: 'max-w-80' }"><UButton size="sm" variant="soft" color="neutral" icon="solar:bolt-linear">ใช้ skill</UButton></UDropdownMenu>
        <UButton v-if="skill" size="sm" variant="soft" trailing-icon="solar:close-circle-linear" :aria-label="`เลิกใช้ skill ${skill}`" @click="skill = undefined">{{ skill }}</UButton>
      </div>
      <form class="flex items-end gap-2" :class="data.skills.length ? 'p-3' : 'border-t border-default p-3'" @submit.prevent="ask(text)">
        <UTextarea v-model="text" :rows="1" autoresize :maxrows="5" maxlength="4000" size="lg" placeholder="ถามหรือสั่งให้สร้าง แก้ไข ลบข้อมูลในระบบ" aria-label="คำถาม" class="flex-1" @keydown.enter.exact="submit" />
        <UButton type="submit" size="lg" icon="solar:plain-linear" aria-label="ส่งคำถาม" :disabled="!text.trim() || waiting" />
      </form>
      <USelect v-if="data.models.length > 1" v-model="model" :items="data.models.map(({ id, name }) => ({ label: name, value: id }))" aria-label="โมเดล" size="sm" class="mx-3 -mt-1 mb-2" />
      <p class="px-3 pb-3 text-center text-xs text-muted">AI ตอบผิดได้ และจะไม่บันทึกอะไรจนกว่าคุณกดยืนยัน</p>
    </template>
  </section>
</template>

<script setup lang="ts">
import type { AssistantProposal } from "~/composables/useAssistant";

const { user } = useAuth();
const { can } = useCan();
const { open, turns, waiting, fault } = useAssistant();
const { data } = useFetch<{ name: string; models: { id: string; name: string }[]; skills: { name: string; description: string }[] }>("/api/proxy/assistant", { server: false, key: "assistant-models" });
const model = ref<string>();
watch(data, (value) => { if (!value?.models.some(({ id }) => id === model.value)) model.value = value?.models[0]?.id; }, { immediate: true });

const examples = [
  ...(can("projects") ? ["14 วันข้างหน้ามีงานอะไรบ้าง"] : []), ...(can("equipment") ? ["สัปดาห์หน้าไมค์ว่างกี่ตัว"] : []),
  ...(can("invoices") ? ["ใครค้างชำระและเกินกำหนดบ้าง"] : []), ...(can("rentals") ? ["มีของชิ้นไหนเลยกำหนดคืน"] : []),
].slice(0, 4);

/** Applies to the next question; left alone, the model chooses by itself. */
const skill = ref<string>();
const skillItems = computed(() => (data.value?.skills ?? []).map(({ name, description }) => ({ label: name, description, onSelect: () => { skill.value = name; } })));
const text = ref("");
const scroller = useTemplateRef<HTMLElement>("scroller");
watch([turns, waiting, fault], async () => {
  await nextTick();
  scroller.value?.scrollTo({ top: scroller.value.scrollHeight });
}, { deep: true });

const send = async () => {
  waiting.value = true;
  fault.value = "";
  try {
    const messages = turns.value.slice(-19).map(({ role, content }) => ({ role, content: content || "(เสนอรายการให้ยืนยัน)" }));
    const { reply, actions } = await $fetch<{ reply: string; actions?: AssistantProposal[] }>("/api/proxy/assistant/chat", { method: "POST", body: { model: model.value, skill: skill.value, messages } });
    turns.value.push({ role: "assistant", content: reply.slice(0, 8000), actions: actions?.length ? actions : undefined });
    skill.value = undefined;
  } catch (cause) {
    fault.value = apiError(cause, "AI ไม่ตอบกลับ กรุณาลองใหม่");
  } finally {
    waiting.value = false;
  }
};
const ask = async (question: string) => {
  if (!question.trim() || waiting.value) return;
  // A question that failed is replaced, not stacked under the next one.
  if (turns.value.at(-1)?.role === "user") turns.value.pop();
  turns.value.push({ role: "user", content: question.trim() });
  text.value = "";
  await send();
};
/** Enter also confirms a word in Thai and other input methods; that press must not send. */
const submit = (event: KeyboardEvent) => {
  if (event.isComposing) return;
  event.preventDefault();
  void ask(text.value);
};
</script>
