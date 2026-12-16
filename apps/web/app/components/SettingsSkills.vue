<template>
  <section class="panel">
    <div class="flex flex-wrap items-center gap-2 border-b border-default p-4 sm:px-6">
      <div class="mr-auto min-w-0"><h2 class="font-semibold text-highlighted">Skill ของผู้ช่วย AI</h2><p class="text-sm text-muted">คำสั่งเฉพาะเรื่องที่เขียนให้ AI เช่น วิธีร่างข้อความถึงลูกค้า หรือเงื่อนไขการคิดราคา AI เลือกใช้เองเมื่อเรื่องตรงกับช่อง “ใช้เมื่อ”</p></div>
      <UButton variant="soft" color="neutral" icon="solar:upload-linear" @click="picker?.click()">นำเข้า SKILL.md</UButton>
      <input ref="picker" type="file" accept=".md,.txt,text/markdown,text/plain" class="hidden" aria-label="ไฟล์ SKILL.md" @change="read">
      <UButton icon="solar:add-circle-linear" @click="show()">เพิ่ม skill</UButton>
    </div>
    <ErrorState v-if="error" message="โหลด skill ไม่สำเร็จ" @retry="refresh()" />
    <p v-else-if="!skills.length" class="p-8 text-center text-sm text-muted">ยังไม่มี skill</p>
    <ul v-else class="divide-y divide-default">
      <li v-for="skill in skills" :key="skill.id" class="flex items-center gap-3 px-4 py-3 sm:px-6">
        <div class="min-w-0 flex-1"><p class="font-medium" :class="!skill.isActive && 'text-muted'">{{ skill.name }}</p><p class="line-clamp-2 text-sm text-muted">{{ skill.description }}</p></div>
        <USwitch :model-value="skill.isActive" :aria-label="`เปิดใช้ ${skill.name}`" :disabled="Boolean(busy)" @update:model-value="(isActive: boolean) => toggle(skill, isActive)" />
        <UButton variant="ghost" color="neutral" icon="solar:pen-linear" :aria-label="`แก้ไข ${skill.name}`" @click="show(skill)" />
        <UButton variant="ghost" color="error" icon="solar:trash-bin-minimalistic-linear" :aria-label="`ลบ ${skill.name}`" @click="removing = skill" />
      </li>
    </ul>

    <UModal v-model:open="open" :title="editing ? 'แก้ไข skill' : 'เพิ่ม skill'">
      <template #body>
        <form class="space-y-4" @submit.prevent="save">
          <UAlert v-if="fault" color="error" :title="fault" />
          <UFormField label="ชื่อ skill" name="name"><UInput v-model="form.name" maxlength="80" placeholder="ร่างข้อความถึงลูกค้า" class="w-full" /></UFormField>
          <UFormField label="ใช้เมื่อ" name="description" help="AI อ่านช่องนี้เพื่อตัดสินใจว่าจะใช้ skill นี้หรือไม่"><UTextarea v-model="form.description" :rows="2" maxlength="500" placeholder="เมื่อผู้ใช้ขอให้ร่างข้อความ อีเมล หรือ LINE ถึงลูกค้า" class="w-full" /></UFormField>
          <UFormField label="คำสั่ง" name="content" :help="`${form.content.length.toLocaleString()} / 20,000 ตัวอักษร`"><UTextarea v-model="form.content" :rows="10" maxlength="20000" placeholder="เขียนเป็นข้อ ๆ ว่า AI ต้องทำอะไร ใช้น้ำเสียงแบบไหน และห้ามทำอะไร" class="w-full" :ui="{ base: 'font-mono text-sm' }" /></UFormField>
          <div class="flex justify-end gap-2"><UButton variant="soft" color="neutral" @click="open = false">ยกเลิก</UButton><UButton type="submit" :loading="saving">บันทึก</UButton></div>
        </form>
      </template>
    </UModal>
    <ConfirmDialog :open="Boolean(removing)" title="ลบ skill" :message="`ลบ “${removing?.name}” ออกจากผู้ช่วย AI`" :loading="busy === 'remove'" @confirm="remove" @cancel="removing = undefined" />
  </section>
</template>

<script setup lang="ts">
interface Skill { id: string; name: string; description: string; content: string; isActive: boolean }
const { busy, run } = useAction();
const toast = useToast();
const { data: skills, error, refresh } = await useFetch<Skill[]>("/api/proxy/ai-provider/skills", { default: () => [] });
const changed = () => Promise.all([refresh(), refreshNuxtData("assistant-models")]);

const open = ref(false);
const saving = ref(false);
const fault = ref("");
const editing = ref<Skill>();
const form = reactive({ name: "", description: "", content: "" });
const show = (skill?: Skill, draft: Partial<typeof form> = {}) => {
  editing.value = skill;
  fault.value = "";
  Object.assign(form, { name: skill?.name ?? "", description: skill?.description ?? "", content: skill?.content ?? "" }, draft);
  open.value = true;
};

const picker = useTemplateRef<HTMLInputElement>("picker");
/** Opens the form filled in, so the file can be checked before it is saved. */
const read = async (event: Event) => {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = "";
  if (!file) return;
  if (file.size > 200_000) {
    toast.add({ title: "ไฟล์ใหญ่เกินไป", color: "error" });
    return;
  }
  const skill = parseSkill(await file.text(), file.name);
  show(undefined, skill);
  if (skill.content.length > 20_000) fault.value = "คำสั่งยาวเกิน 20,000 ตัวอักษร กรุณาตัดให้สั้นลงก่อนบันทึก";
};

const send = (id: string | undefined, body: Omit<Skill, "id">) => $fetch(`/api/proxy/ai-provider/skills${id ? `/${id}` : ""}`, { method: id ? "PATCH" : "POST", body });
const save = async () => {
  const body = { name: form.name.trim(), description: form.description.trim(), content: form.content.trim() };
  if (!body.name || !body.description || !body.content) {
    fault.value = "กรุณากรอกให้ครบทั้ง 3 ช่อง";
    return;
  }
  saving.value = true;
  fault.value = "";
  try {
    await send(editing.value?.id, { ...body, isActive: editing.value?.isActive ?? true });
    open.value = false;
    toast.add({ title: "บันทึก skill แล้ว", color: "success" });
    await changed();
  } catch (cause) {
    fault.value = apiError(cause);
  } finally {
    saving.value = false;
  }
};
const toggle = async ({ id, name, description, content }: Skill, isActive: boolean) => {
  await run(id, () => send(id, { name, description, content, isActive }), isActive ? `เปิดใช้ ${name} แล้ว` : `ปิด ${name} แล้ว`);
  await changed();
};
const removing = ref<Skill>();
const remove = async () => {
  if (await run("remove", () => $fetch(`/api/proxy/ai-provider/skills/${removing.value?.id}`, { method: "DELETE" }), "ลบ skill แล้ว")) {
    removing.value = undefined;
    await changed();
  }
};
</script>
