<template>
  <section class="space-y-5">
    <PageHeader v-if="!embedded" :title="config.title" :subtitle="config.subtitle">
      <template #actions>
        <slot name="actions" />
        <UButton v-if="canWrite" icon="solar:add-circle-linear" @click="show()">{{ config.createLabel ?? "เพิ่มรายการ" }}</UButton>
      </template>
    </PageHeader>
    <UAlert v-if="!canRead" color="warning" title="บัญชีนี้ไม่มีสิทธิ์ดูข้อมูล" />
    <template v-else>
      <PageKpis v-if="config.kpis" ref="kpis" :page="config.kpis" />
      <UAlert v-if="error" color="error" title="โหลดข้อมูลไม่สำเร็จ">
        <template #description><UButton size="sm" variant="soft" @click="refresh()">ลองใหม่</UButton></template>
      </UAlert>
      <DataTable v-else :columns="columns" :rows="visible" :loading="status === 'pending'">
        <template #toolbar>
          <h2 v-if="embedded" class="mr-2 font-semibold text-highlighted">{{ config.title }}</h2>
          <UInput v-model="search" icon="solar:magnifier-linear" aria-label="ค้นหาในหน้านี้" placeholder="ค้นหาในหน้านี้…" class="w-full sm:w-64" />
          <USelect v-if="statusItems" v-model="statusFilter" :items="statusItems" aria-label="สถานะ" class="min-w-36" />
          <DateRangeFilter v-if="config.dateFilter" v-model:from="from" v-model:to="to" :label="config.dateFilter" @change="page = 1" />
          <UButton v-if="embedded && canWrite" icon="solar:add-circle-linear" variant="soft" @click="show()">{{ config.createLabel ?? "เพิ่มรายการ" }}</UButton>
        </template>
        <template v-for="column in config.columns.filter((item) => item.type === 'status')" :key="column.key" #[`cell-${column.key}`]="{ row }">
          <UBadge :color="statusTone[String(getValue(row, column.key))] ?? 'neutral'" variant="subtle" class="rounded-full">
            {{ display(getValue(row, column.key), "status") }}
          </UBadge>
        </template>
        <template v-if="canWrite && !config.createOnly" #actions="{ row }">
          <UButton variant="ghost" color="neutral" icon="solar:pen-linear" aria-label="แก้ไข" @click="show(row)" />
          <UButton v-if="mayRemove(row)" variant="ghost" color="error" icon="solar:trash-bin-minimalistic-linear" aria-label="ลบ" @click="fault = ''; removing = row" />
        </template>
        <template v-if="page > 1 || rows.length === 50" #footer>
          <div class="flex items-center justify-end gap-2 border-t border-default pt-3">
            <UButton variant="soft" color="neutral" :disabled="page === 1 || status === 'pending'" @click="page--">ก่อนหน้า</UButton>
            <span class="text-sm text-muted tabular-nums">หน้า {{ page }}</span>
            <UButton variant="soft" color="neutral" :disabled="rows.length < 50 || status === 'pending'" @click="page++">ถัดไป</UButton>
          </div>
        </template>
      </DataTable>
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
            <DateField v-else-if="field.type === 'datetime-local' && !assignedOnly" v-model="form[field.key]" time />
            <NumberInput v-else-if="field.type === 'number'" v-model="form[field.key]" step="any" :disabled="assignedOnly" class="w-full" />
            <UInput
              v-else v-model="form[field.key]" :type="field.type ?? 'text'"
              :disabled="assignedOnly" class="w-full"
            />
          </UFormField>
          <div class="mt-2 flex justify-end gap-2">
            <UButton type="button" variant="soft" color="neutral" @click="open = false">ยกเลิก</UButton>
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
            <UButton variant="soft" color="neutral" @click="removing = undefined">ยกเลิก</UButton>
            <UButton color="error" :loading="saving" @click="remove">ลบรายการ</UButton>
          </div>
        </div>
      </template>
    </UModal>
  </section>
</template>

<script setup lang="ts">
import type { DataColumn } from "~/types/table";
import { operationLabels, type OperationConfig, type OperationField, type OperationOption, type OperationRecord, type OperationValue } from "~/config/operations";

const props = defineProps<{
  config: OperationConfig; revision?: number; embedded?: boolean;
  /** Shows and adds only this project's records. */
  projectId?: string;
}>();
const emit = defineEmits<{ saved: [] }>();
const { can } = useCan();
const { user } = useAuth();
const { formatMoney } = useFormat();
const request = useRequestFetch();
const canRead = computed(() => can(props.config.resource));
const canWrite = computed(() => can(props.config.resource, "write") && Boolean(props.config.fields?.length));
const page = ref(1);
const from = ref("");
const to = ref("");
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

/** Opens the form from outside, with fields already filled in, or for an existing record. */
defineExpose({ create: (defaults: Record<string, string>) => show(undefined, defaults), edit: (row: OperationRecord) => show(row), refresh: () => refresh() });

const { data: rows, status, error, refresh } = await useAsyncData(
  `operation-${props.config.endpoint}-${props.projectId ?? "all"}`,
  () => canRead.value
    ? request<OperationRecord[]>(`/api/proxy/${props.config.endpoint}`, { query: { projectId: props.projectId, page: page.value, from: from.value || undefined, to: to.value || undefined } })
    : Promise.resolve([]),
  { default: () => [], watch: [page, from, to, canRead, () => props.revision] },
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
  if (type === "money") return formatMoney(Number(value));
  return type === "status" ? operationLabels[String(value)] ?? String(value) : String(value);
};

const statusTone: Record<string, "success" | "warning" | "error" | "info" | "neutral" | "primary"> = {
  OPEN: "warning", IN_PROGRESS: "primary", DONE: "success", ACTIVE: "primary", RETURNED: "success", CANCELLED: "neutral",
  SCHEDULED: "warning", PENDING: "warning", ACCEPTED: "success", DECLINED: "error", HIGH: "error", NORMAL: "neutral", LOW: "neutral", PASS: "success", FAIL: "error", NOTE: "warning", CREATE: "success", UPDATE: "primary", DELETE: "error", ASSISTANT: "primary", MCP: "info", IN_USE: "success", IDLE: "neutral", SIGNED_IN: "success", SIGN_IN_FAILED: "error",
};
const columns = computed<DataColumn<OperationRecord>[]>(() => props.config.columns.filter((column) => !(props.projectId && column.key.startsWith("project."))).map((column) => ({
  key: column.key, label: column.label, value: (row) => display(getValue(row, column.key), column.type),
})));

const statusFilter = ref("ALL");
const statusItems = computed(() => {
  const options = props.config.fields?.find((field) => field.key === "status")?.options;
  return options && [{ label: "ทุกสถานะ", value: "ALL" }, ...options];
});
const visible = computed(() => {
  const query = search.value.trim().toLocaleLowerCase();
  return rows.value.filter((row) => (statusFilter.value === "ALL" || row.status === statusFilter.value) &&
    (!query || props.config.columns.some((column) =>
      display(getValue(row, column.key), column.type).toLocaleLowerCase().includes(query))));
});
const kpis = ref<{ refresh: () => Promise<void> }>();
watch(rows, () => { void kpis.value?.refresh(); });

const managesTasks = computed(() => ["OWNER", "PROJECT_MANAGER"].includes(user.value?.role ?? ""));
const assignedOnly = computed(() => props.config.resource === "tasks" && Boolean(editing.value) &&
  !managesTasks.value && editing.value?.createdById !== user.value?.id);
const formFields = computed(() => (props.config.fields ?? []).filter(field => (!field.privileged || managesTasks.value) && !(props.projectId && field.key === "projectId")));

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

const show = async (row?: OperationRecord, defaults: Record<string, string> = {}) => {
  editing.value = row;
  fault.value = "";
  optionError.value = false;
  for (const field of formFields.value) {
    const value = row?.[field.key];
    form[field.key] = typeof value === "string" && field.type === "datetime-local" ? localDate(value)
      : value != null ? String(value) : defaults[field.key] ?? field.options?.[0]?.value ?? "";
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
      if (field.required && !value) throw { data: { message: `กรุณา${field.options || field.source || field.type === "datetime-local" ? "เลือก" : "กรอก"}${field.label}` } };
      body[field.key] = !value ? null : field.type === "number" ? Number(value)
        : field.type === "datetime-local" ? new Date(value).toISOString() : value;
    }
    if (props.projectId && props.config.fields?.some((field) => field.key === "projectId")) body.projectId = props.projectId;
    const id = editing.value?.id;
    await request(`/api/proxy/${props.config.endpoint}${id ? `/${encodeURIComponent(id)}` : ""}`, {
      method: id ? "PATCH" : "POST", body,
    });
    open.value = false;
    await refresh();
    emit("saved");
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
    emit("saved");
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
