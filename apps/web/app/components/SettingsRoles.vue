<template>
  <section class="space-y-4">
    <ErrorState v-if="error" message="โหลดสิทธิ์ไม่สำเร็จ" @retry="refresh()" />
    <template v-else-if="data">
      <div class="flex gap-2 overflow-x-auto pb-1" role="tablist" aria-label="บทบาท">
        <button
          v-for="entry in editable"
          :key="entry.role"
          type="button"
          role="tab"
          :aria-selected="role === entry.role"
          class="min-h-11 shrink-0 rounded-xl border px-4 text-sm font-medium"
          :class="role === entry.role ? 'border-primary bg-primary text-white' : 'border-default bg-panel text-toned hover:border-accented'"
          @click="choose(entry.role)"
        >{{ t(`roles.${entry.role}`) }}</button>
      </div>

      <div class="panel">
        <div class="border-b border-default p-4 sm:px-6">
          <h2 class="font-semibold text-highlighted">{{ t(`roles.${role}`) }} เห็นอะไรได้บ้าง</h2>
          <p class="text-sm text-muted">ส่วนที่ตั้งเป็น "ไม่เห็น" จะหายจากเมนู และเปิดผ่านลิงก์ตรงไม่ได้ มีผลทันทีกับคนที่ล็อกอินอยู่ เจ้าของระบบเห็นทุกส่วนเสมอ</p>
        </div>
        <ul class="divide-y divide-default">
          <li v-for="item in data.resources" :key="item.resource" class="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:py-2 sm:items-center sm:justify-between sm:px-6">
            <span :id="`section-${item.resource}`" class="font-medium">{{ t(`settings.resources.${item.resource}`) }}</span>
            <div class="grid grid-flow-col auto-cols-fr rounded-lg bg-muted p-0.5 sm:w-60" role="radiogroup" :aria-labelledby="`section-${item.resource}`">
              <button
                v-for="level in levels.filter((option) => option.value !== 'WRITE' || !item.readOnly)"
                :key="level.value"
                type="button"
                role="radio"
                :aria-checked="draft[item.resource] === level.value"
                class="flex min-h-10 items-center justify-center gap-1 rounded-md px-1.5 text-xs sm:min-h-7"
                :class="draft[item.resource] === level.value ? ['bg-panel font-semibold shadow-sm', level.tone] : 'text-muted hover:text-highlighted'"
                @click="draft[item.resource] = level.value"
              ><UIcon :name="level.icon" class="size-3.5 shrink-0" />{{ level.label }}</button>
            </div>
          </li>
        </ul>
        <div class="sticky bottom-0 flex items-center justify-end gap-2 rounded-b-2xl border-t border-default bg-panel p-4 sm:px-6">
          <span v-if="changes.length" class="mr-auto text-sm text-muted">แก้ {{ changes.length }} ส่วน</span>
          <UButton variant="soft" color="neutral" :disabled="!changes.length" @click="reset">ยกเลิก</UButton>
          <UButton :loading="saving" :disabled="!changes.length" @click="save">บันทึกสิทธิ์</UButton>
        </div>
      </div>
    </template>
  </section>
</template>

<script setup lang="ts">
import type { Role } from "@rentflow/shared";
import type { PermissionLevel } from "~/composables/useAuth";

interface RoleAccess { role: Role; permissions: Record<string, PermissionLevel> }

const { t } = useI18n();
const toast = useToast();
const { data, error, refresh } = await useFetch<{ resources: { resource: string; readOnly: boolean }[]; roles: RoleAccess[] }>("/api/proxy/roles");

const levels: { value: PermissionLevel; label: string; icon: string; tone: string }[] = [
  { value: "NONE", label: "ไม่เห็น", icon: "solar:eye-closed-linear", tone: "text-error" },
  { value: "READ", label: "ดูได้", icon: "solar:eye-linear", tone: "text-highlighted" },
  { value: "WRITE", label: "แก้ไขได้", icon: "solar:pen-linear", tone: "text-primary" },
];

const editable = computed(() => data.value?.roles.filter((entry) => entry.role !== "OWNER") ?? []);
const role = ref<Role>("PROJECT_MANAGER");
const saved = computed(() => editable.value.find((entry) => entry.role === role.value)?.permissions ?? {});
const draft = ref<Record<string, PermissionLevel>>({ ...saved.value });
const reset = () => { draft.value = { ...saved.value }; };
const changes = computed(() => Object.entries(draft.value).flatMap(([resource, level]) =>
  level === saved.value[resource] ? [] : [{ resource, level }]));

const choose = (next: Role) => {
  if (changes.value.length) {
    toast.add({ title: "มีสิทธิ์ที่ยังไม่บันทึก", description: "กดบันทึกหรือยกเลิกก่อนเปลี่ยนบทบาท", color: "warning" });
    return;
  }
  role.value = next;
  reset();
};

const saving = ref(false);
const save = async () => {
  saving.value = true;
  try {
    await $fetch(`/api/proxy/roles/${role.value}`, { method: "PUT", body: { permissions: changes.value } });
    await refresh();
    reset();
    toast.add({ title: `บันทึกสิทธิ์ ${t(`roles.${role.value}`)} แล้ว`, color: "success" });
  } catch {
    toast.add({ title: "บันทึกสิทธิ์ไม่สำเร็จ กรุณาลองใหม่", color: "error" });
  } finally {
    saving.value = false;
  }
};
</script>
