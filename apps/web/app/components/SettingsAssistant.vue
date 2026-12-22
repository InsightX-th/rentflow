<template>
  <section class="space-y-4">
    <ErrorState v-if="error" message="โหลดการตั้งค่า AI ไม่สำเร็จ" @retry="refresh()" />
    <form v-else class="panel" @submit.prevent="save">
      <div class="flex items-start gap-3 border-b border-default p-4 sm:px-6">
        <span class="grid size-10 shrink-0 place-items-center rounded-xl bg-primary-soft text-primary"><UIcon name="solar:slider-horizontal-linear" class="size-5" /></span>
        <div><h2 class="font-semibold text-highlighted">ผู้ให้บริการ AI</h2><p class="text-sm text-muted">ปลายทางใดก็ได้ที่เข้ากันได้กับ OpenAI เช่น Ollama, LM Studio, llama.cpp, vLLM</p></div>
        <UBadge :color="data?.saved ? 'success' : 'neutral'" variant="subtle" class="ml-auto shrink-0 whitespace-nowrap rounded-full">{{ data?.saved ? "ตั้งค่าแล้ว" : "ยังไม่ได้ตั้งค่า" }}</UBadge>
      </div>
      <div class="space-y-6 p-4 sm:px-6">
        <UAlert v-if="fault" color="error" :title="fault" />
        <div class="grid gap-4 sm:grid-cols-2">
          <UFormField label="ชื่อที่แสดง" name="name"><UInput v-model="form.name" maxlength="100" placeholder="Local AI" class="w-full" /></UFormField>
          <UFormField label="URL ฐาน" name="baseUrl"><UInput v-model="form.baseUrl" inputmode="url" maxlength="300" placeholder="http://127.0.0.1:11434/v1" class="w-full" /></UFormField>
          <UFormField label="คีย์ API" name="apiKey" :help="keyHelp"><UInput v-model="form.apiKey" :type="showKey ? 'text' : 'password'" autocomplete="new-password" maxlength="500" class="w-full" :ui="{ base: 'pe-10' }">
            <template #trailing>
              <UButton :icon="showKey ? 'solar:eye-closed-linear' : 'solar:eye-linear'" variant="ghost" color="neutral" size="xs" :aria-label="showKey ? 'ซ่อนคีย์' : 'แสดงคีย์'" :aria-pressed="showKey" @click="showKey = !showKey" />
            </template>
          </UInput></UFormField>
        </div>
        <UAlert v-if="outside" color="warning" variant="subtle" icon="solar:shield-warning-linear" title="ที่อยู่นี้อยู่นอกเครือข่ายของคุณ" description="คำถามและข้อมูลงาน ลูกค้า และยอดเงินที่ AI ใช้ตอบ จะถูกส่งไปที่นั่น" />

        <div>
          <div class="mb-2 flex items-center justify-between gap-2"><h3 class="font-semibold text-highlighted">โมเดล</h3><UButton variant="soft" icon="solar:refresh-linear" :loading="busy === 'find'" :disabled="!form.baseUrl.trim()" @click="find">ค้นหาโมเดล</UButton></div>
          <div v-if="found.length" class="mb-3 rounded-xl bg-muted p-3">
            <p class="mb-2 text-sm text-muted">พบ {{ found.length }} โมเดล แตะเพื่อเพิ่ม</p>
            <div class="flex max-h-48 flex-wrap gap-2 overflow-y-auto"><UButton v-for="id in found" :key="id" size="sm" variant="outline" color="neutral" :icon="has(id) ? 'solar:check-circle-bold' : 'solar:add-circle-linear'" :disabled="has(id)" class="font-mono" @click="addModel(id)">{{ id }}</UButton></div>
          </div>
          <p v-if="!form.models.length" class="rounded-xl border border-dashed border-default p-5 text-center text-sm text-muted">กด “ค้นหาโมเดล” หรือเพิ่มเองอย่างน้อย 1 ตัว ตัวแรกคือตัวที่ใช้เป็นค่าเริ่มต้น</p>
          <div v-else class="space-y-2">
            <fieldset v-for="(model, index) in form.models" :key="index" class="rounded-xl border border-default p-3">
              <legend class="sr-only">โมเดลที่ {{ index + 1 }}</legend>
              <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-[2fr_2fr_1fr_1fr_1fr_auto]">
                <UFormField label="ID โมเดล"><UInput v-model="model.id" maxlength="200" class="w-full font-mono" /></UFormField>
                <UFormField label="ชื่อที่แสดง"><UInput v-model="model.name" maxlength="200" :placeholder="model.id" class="w-full" /></UFormField>
                <UFormField label="หน้าต่างบริบท"><NumberInput v-model="model.contextWindow" min="1000" step="1" placeholder="โทเค็น" class="w-full" /></UFormField>
                <UFormField label="เอาต์พุตสูงสุด"><NumberInput v-model="model.maxOutput" min="1" step="1" placeholder="โทเค็น" class="w-full" /></UFormField>
                <UFormField label="ระดับความพยายาม"><USelect v-model="model.effort" :items="efforts" class="w-full" /></UFormField>
                <UButton variant="ghost" color="error" icon="solar:trash-bin-minimalistic-linear" :aria-label="`ลบโมเดล ${model.id || index + 1}`" class="self-end justify-self-end" @click="form.models.splice(index, 1)" />
              </div>
            </fieldset>
          </div>
          <UButton variant="soft" color="neutral" icon="solar:add-linear" class="mt-2" :disabled="form.models.length >= 20" @click="addModel('')">เพิ่มโมเดล</UButton>
        </div>

        <div>
          <h3 class="mb-2 font-semibold text-highlighted">เฮดเดอร์</h3>
          <div v-for="(header, index) in form.headers" :key="index" class="mb-2 flex gap-2">
            <UInput v-model="header.name" placeholder="Header-Name" :aria-label="`ชื่อเฮดเดอร์ ${index + 1}`" class="min-w-0 flex-1" />
            <UInput v-model="header.value" type="password" autocomplete="off" :placeholder="header.saved ? 'บันทึกค่าไว้แล้ว' : 'ค่า'" :aria-label="`ค่าเฮดเดอร์ ${index + 1}`" class="min-w-0 flex-1" />
            <UButton variant="ghost" color="error" icon="solar:trash-bin-minimalistic-linear" :aria-label="`ลบเฮดเดอร์ ${index + 1}`" @click="form.headers.splice(index, 1)" />
          </div>
          <UButton variant="soft" color="neutral" icon="solar:add-linear" :disabled="form.headers.length >= 10" @click="form.headers.push({ name: '', value: '', saved: false })">เพิ่มเฮดเดอร์</UButton>
        </div>
      </div>
      <div class="flex flex-wrap justify-end gap-2 border-t border-default p-4 sm:px-6">
        <UButton v-if="data?.saved" variant="outline" color="error" class="mr-auto" :loading="busy === 'remove'" @click="remove">เลิกเชื่อมต่อ</UButton>
        <UButton v-if="data?.saved" variant="soft" icon="solar:magic-stick-3-linear" @click="assistantOpen = true">เปิดผู้ช่วย AI</UButton>
        <UButton type="submit" :loading="busy === 'save'">บันทึกการตั้งค่า AI</UButton>
      </div>
    </form>
  </section>
</template>

<script setup lang="ts">
interface Saved {
  saved: boolean; name?: string; baseUrl?: string; hasKey?: boolean; headers?: { name: string }[];
  models?: { id: string; name: string; contextWindow: number | null; maxOutput: number | null; effort: string }[];
}
const { busy, run } = useAction();
const { open: assistantOpen } = useAssistant();
const { data, error, refresh } = await useFetch<Saved>("/api/proxy/ai-provider");

/** The select cannot hold an empty value. */
const AUTO = "default";
const efforts = [{ label: "ค่าเริ่มต้น", value: AUTO }, { label: "ต่ำ", value: "low" }, { label: "กลาง", value: "medium" }, { label: "สูง", value: "high" }];
/** Only what is typed now can be shown; the saved key never comes back from the API. */
const showKey = ref(false);
const form = reactive({
  name: "", baseUrl: "", apiKey: "", headers: [] as { name: string; value: string; saved: boolean }[],
  models: [] as { id: string; name: string; contextWindow: string; maxOutput: string; effort: string }[],
});
watch(data, (value) => {
  form.name = value?.name ?? "";
  form.baseUrl = value?.baseUrl ?? "";
  form.apiKey = "";
  form.headers = (value?.headers ?? []).map(({ name }) => ({ name, value: "", saved: true }));
  form.models = (value?.models ?? []).map((model) => ({ ...model, contextWindow: String(model.contextWindow ?? ""), maxOutput: String(model.maxOutput ?? ""), effort: model.effort || AUTO }));
}, { immediate: true });

const host = (url: string) => { try { return new URL(url); } catch { return null; } };
/** The API forgets the saved key when the server changes, so say so before it surprises anyone. */
const moved = computed(() => Boolean(data.value?.saved) && host(form.baseUrl)?.origin !== host(data.value?.baseUrl ?? "")?.origin);
const keyHelp = computed(() => !data.value?.hasKey ? "เว้นว่างได้ถ้าเซิร์ฟเวอร์ไม่ใช้คีย์"
  : moved.value ? "เปลี่ยนเซิร์ฟเวอร์แล้ว ต้องกรอกคีย์ใหม่" : "บันทึกคีย์ไว้แล้ว เว้นว่างไว้เพื่อใช้คีย์เดิม");
const outside = computed(() => {
  const name = host(form.baseUrl)?.hostname;
  return Boolean(name) && !/^(localhost|\[::1\]|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|[^.]+$|.*\.(local|lan|internal|home)$)/.test(name ?? "");
});

const found = ref<string[]>([]);
const has = (id: string) => form.models.some((model) => model.id === id);
const addModel = (id: string) => form.models.push({ id, name: "", contextWindow: "", maxOutput: "", effort: AUTO });
const connection = () => ({
  baseUrl: form.baseUrl.trim(), apiKey: form.apiKey.trim(),
  headers: form.headers.filter((header) => header.name.trim()).map(({ name, value }) => ({ name: name.trim(), value })),
});
const find = () => run("find", async () => {
  found.value = (await $fetch<{ models: string[] }>("/api/proxy/ai-provider/models", { method: "POST", body: connection() })).models;
}, "เชื่อมต่อ AI ได้");

const fault = ref("");
const save = async () => {
  fault.value = !form.name.trim() ? "กรุณากรอกชื่อที่แสดง" : !host(form.baseUrl) ? "กรุณากรอก URL ฐานให้ถูกต้อง เช่น http://127.0.0.1:11434/v1"
    : !form.models.some((model) => model.id.trim()) ? "เพิ่มโมเดลอย่างน้อย 1 ตัว" : "";
  if (fault.value) return;
  const body = {
    ...connection(), name: form.name.trim(),
    models: form.models.filter((model) => model.id.trim()).map((model) => ({
      id: model.id.trim(), name: model.name.trim(), contextWindow: Number(model.contextWindow) || null, maxOutput: Number(model.maxOutput) || null, effort: model.effort === AUTO ? "" : model.effort,
    })),
  };
  if (await run("save", () => $fetch("/api/proxy/ai-provider", { method: "PUT", body }), "บันทึกการตั้งค่า AI แล้ว")) await Promise.all([refresh(), refreshNuxtData("assistant-models")]);
};
const remove = async () => {
  if (await run("remove", () => $fetch("/api/proxy/ai-provider", { method: "DELETE" }), "เลิกเชื่อมต่อ AI แล้ว")) await Promise.all([refresh(), refreshNuxtData("assistant-models")]);
};
</script>
