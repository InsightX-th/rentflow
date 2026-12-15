<template>
  <section class="space-y-4">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <h2 class="text-xl font-semibold">{{ config.title }}</h2>
      <UButton v-if="canWrite" icon="solar:add-circle-linear" @click="show()">เพิ่มรายการ</UButton>
    </div>
    <UAlert v-if="!canRead" color="warning" title="บัญชีนี้ไม่มีสิทธิ์ดูข้อมูล" />
    <template v-else>
      <UInput v-model="search" aria-label="ค้นหาในหน้านี้" placeholder="ค้นหาในหน้านี้" class="w-full sm:max-w-xs" />
      <UAlert v-if="error" color="error" title="โหลดข้อมูลไม่สำเร็จ">
        <template #description><UButton size="sm" variant="soft" @click="refresh()">ลองใหม่</UButton></template>
      </UAlert>
      <p v-else-if="status === 'pending'" role="status">กำลังโหลด…</p>
      <p v-else-if="!visible.length" class="rounded-lg border border-default p-4 text-muted">ไม่พบรายการ</p>
      <div v-else class="overflow-hidden rounded-lg border border-default">
        <div
          v-for="row in visible"
          :key="row.id"
          class="grid gap-3 border-b border-default p-3 last:border-b-0 lg:grid-cols-[1fr_auto]"
        >
          <dl class="grid grid-cols-2 gap-3 md:flex md:flex-wrap md:gap-x-8">
            <div v-for="column in config.columns" :key="column.key" class="min-w-0">
              <dt class="text-sm text-muted">{{ column.label }}</dt>
              <dd class="break-words text-sm font-medium">{{ display(getValue(row, column.key), column.type) }}</dd>
            </div>
          </dl>
          <div v-if="canWrite && !config.createOnly" class="flex items-center gap-2">
            <UButton size="sm" variant="soft" @click="show(row)">แก้ไข</UButton>
            <UButton v-if="mayRemove(row)" size="sm" variant="ghost" color="error" @click="fault = ''; removing = row">ลบ</UButton>
          </div>
        </div>
      </div>
      <div v-if="page > 1 || rows.length === 50" class="flex items-center gap-3">
        <UButton variant="soft" :disabled="page === 1 || status === 'pending'" @click="page--">ก่อนหน้า</UButton>
        <span class="text-sm text-muted">หน้า {{ page }}</span>
        <UButton variant="soft" :disabled="rows.length < 50 || status === 'pending'" @click="page++">ถัดไป</UButton>
      </div>
    </template>

    <UModal v-model:open="open" :title="editing ? 'แก้ไขรายการ' : 'เพิ่มรายการ'">
      <template #body>
        <form class="grid gap-3" @submit.prevent="save">
          <UAlert v-if="fault" color="error" :title="fault" />
          <UAlert v-if="optionError" color="warning" title="ตัวเลือกบางรายการโหลดไม่สำเร็จ" />
          <UFormField
            v-for="field in formFields"
            :key="field.key"
            :label="field.label"
            :name="field.key"
            :required="field.required"
          >
            <USelect
              v-if="field.options || field.source"
              :model-value="form[field.key] ?? ''"
              :items="fieldOptions(field).map(item => ({ ...item, value: item.value || '__none' }))"
              :placeholder="field.required ? 'เลือกรายการ' : 'ไม่ระบุ'"
              :disabled="(assignedOnly && field.key !== 'status') || (Boolean(editing) && field.readonlyOnEdit) || Boolean(field.parent && !form[field.parent])"
              class="w-full"
              @update:model-value="setField(field, $event === '__none' ? '' : $event)"
            />
            <UTextarea v-else-if="field.type === 'textarea'" v-model="form[field.key]" :disabled="assignedOnly" class="w-full" />
            <UInput
              v-else v-model="form[field.key]" :type="field.type ?? 'text'" :step="field.type === 'number' ? 'any' : undefined"
              :disabled="assignedOnly" class="w-full"
            />
          </UFormField>
          <div class="mt-2 flex justify-end gap-2">
            <UButton type="button" variant="ghost" @click="open = false">ยกเลิก</UButton>
            <UButton type="submit" :loading="saving">บันทึก</UButton>
          </div>
        </form>
      </template>
    </UModal>
    <UModal :open="Boolean(removing)" title="ลบรายการนี้" @update:open="(isOpen) => { if (!isOpen) removing = undefined; }">
      <template #body>
        <div class="space-y-3">
          <UAlert v-if="fault" color="error" :title="fault" />
          <p>รายการนี้จะถูกลบออกจากระบบ</p>
          <div class="flex justify-end gap-2">
            <UButton variant="ghost" @click="removing = undefined">ยกเลิก</UButton>
            <UButton color="error" :loading="saving" @click="remove">ลบรายการ</UButton>
          </div>
        </div>
      </template>
    </UModal>
  </section>
</template>

<script setup lang="ts">
import { operationLabels, type OperationConfig, type OperationField, type OperationOption, type OperationRecord, type OperationValue } from "~/config/operations";

const props = defineProps<{ config: OperationConfig; revision?: number }>();
const { can } = useCan();
const { user } = useAuth();
const request = useRequestFetch();
const canRead = computed(() => can(props.config.resource));
const canWrite = computed(() => can(props.config.resource, "write") && Boolean(props.config.fields?.length));
const page = ref(1);
const route = useRoute();
const search = ref(typeof route.query.q === "string" ? route.query.q : "");
watch(() => route.query.q, value => { search.value = typeof value === "string" ? value : ""; });
const editing = ref<OperationRecord>();
const open = ref(false);
const saving = ref(false);
const form = reactive<Record<string, string>>({});
const availableOptions = reactive<Record<string, OperationOption[]>>({});
const optionError = ref(false);
const fault = ref("");

const { data: rows, status, error, refresh } = await useAsyncData(
  `operation-${props.config.endpoint}`,
  () => canRead.value
    ? request<OperationRecord[]>(`/api/proxy/${props.config.endpoint}`, { query: { page: page.value } })
    : Promise.resolve([]),
  { default: () => [], watch: [page, canRead, () => props.revision] },
);

const getValue = (row: OperationRecord, key: string): unknown => {
  return key.split(".").reduce<unknown>((value, part) =>
    value && typeof value === "object" ? (value as Record<string, unknown>)[part] : undefined, row);
};

const display = (value: unknown, type?: string) => {
  if (value === null || value === undefined || value === "") return "—";
  if (type === "date" && typeof value === "string") {
    const date = new Date(value);
    if (!Number.isNaN(date.getTime())) return new Intl.DateTimeFormat("th-TH", {
      dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Bangkok",
    }).format(date);
  }
  if (typeof value !== "string" && typeof value !== "number" && typeof value !== "boolean") return "—";
  return type === "status" ? operationLabels[String(value)] ?? String(value) : String(value);
};

const visible = computed(() => {
  const query = search.value.trim().toLocaleLowerCase();
  return query ? rows.value.filter(row => props.config.columns.some(column =>
    display(getValue(row, column.key), column.type).toLocaleLowerCase().includes(query))) : rows.value;
});

const managesTasks = computed(() => ["OWNER", "PROJECT_MANAGER"].includes(user.value?.role ?? ""));
const assignedOnly = computed(() => props.config.resource === "tasks" && Boolean(editing.value) &&
  !managesTasks.value && editing.value?.createdById !== user.value?.id);
const formFields = computed(() => (props.config.fields ?? []).filter(field => !field.privileged || managesTasks.value));

const loadOptions = async (field: OperationField) => {
  if (!field.source) return;
  const parent = field.parent ? form[field.parent] : undefined;
  if (field.parent && !parent) {
    availableOptions[field.key] = [];
    return;
  }
  try {
    const result = await request<OperationRecord[] | { items: OperationRecord[] }>(`/api/proxy/${field.source}`, {
      query: { pageSize: 100, equipmentId: parent },
    });
    if (field.parent && form[field.parent] !== parent) return;
    const records = Array.isArray(result) ? result : result.items;
    availableOptions[field.key] = records.map(record => ({
      value: record.id, label: String(record.name ?? record.serialNumber ?? record.code ?? record.plate ?? record.id),
    }));
  } catch {
    optionError.value = true;
    availableOptions[field.key] = [];
  }
};

const fieldOptions = (field: OperationField): OperationOption[] => {
  const options = field.options ? [...field.options] : [...(availableOptions[field.key] ?? [])];
  const selected = form[field.key];
  if (field.source && selected && !options.some(option => option.value === selected)) {
    options.push({ value: selected, label: "รายการเดิม" });
  }
  if (!field.required) options.unshift({ value: "", label: "ไม่ระบุ" });
  return options;
};

const setField = async (field: OperationField, value: string | number | undefined) => {
  form[field.key] = String(value ?? "");
  await Promise.all(formFields.value.filter(item => item.parent === field.key).map(item => {
    form[item.key] = "";
    return loadOptions(item);
  }));
};

const localDate = (value: string) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};

const show = async (row?: OperationRecord) => {
  editing.value = row;
  fault.value = "";
  optionError.value = false;
  for (const field of formFields.value) {
    const value = row?.[field.key];
    form[field.key] = typeof value === "string" && field.type === "datetime-local" ? localDate(value)
      : value != null ? String(value) : field.options?.[0]?.value ?? "";
  }
  open.value = true;
  await Promise.all(formFields.value.map(loadOptions));
};

const message = (cause: unknown) => {
  if (cause && typeof cause === "object" && "data" in cause) {
    const data = cause.data as { message?: string | string[] } | undefined;
    if (data?.message) return Array.isArray(data.message) ? data.message.join(" · ") : data.message;
  }
  return "ทำรายการไม่สำเร็จ กรุณาลองใหม่";
};

const save = async () => {
  if (saving.value) return;
  saving.value = true;
  fault.value = "";
  try {
    const body: Record<string, OperationValue> = {};
    for (const field of formFields.value) {
      const value = form[field.key]?.trim();
      if (field.required && !value) throw { data: { message: `กรุณาระบุ${field.label}` } };
      body[field.key] = !value ? null : field.type === "number" ? Number(value)
        : field.type === "datetime-local" ? new Date(value).toISOString() : value;
    }
    const id = editing.value?.id;
    await request(`/api/proxy/${props.config.endpoint}${id ? `/${encodeURIComponent(id)}` : ""}`, {
      method: id ? "PATCH" : "POST", body,
    });
    open.value = false;
    await refresh();
  } catch (cause) {
    fault.value = message(cause);
  } finally {
    saving.value = false;
  }
};

const removing = ref<OperationRecord>();
const remove = async () => {
  if (!removing.value || saving.value) return;
  saving.value = true;
  fault.value = "";
  try {
    await request(`/api/proxy/${props.config.endpoint}/${encodeURIComponent(removing.value.id)}`, { method: "DELETE" });
    removing.value = undefined;
    await refresh();
  } catch (cause) {
    fault.value = message(cause);
  } finally {
    saving.value = false;
  }
};

const mayRemove = (row: OperationRecord) => {
  return props.config.allowDelete && (props.config.resource !== "tasks" || managesTasks.value || row.createdById === user.value?.id);
};
</script>
