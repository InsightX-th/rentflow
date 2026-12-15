<template>
  <UButton color="neutral" variant="soft" :loading="busy" @click="download">ส่งออก CSV</UButton>
</template>

<script setup lang="ts">
type Field = { label: string; key: string };
type CellRecord = Record<string, unknown>;
const props = defineProps<{
  endpoint: string;
  filename: string;
  fields: readonly Field[];
  filters?: Record<string, string | number | undefined>;
}>();
const busy = ref(false);
const toast = useToast();

const csvCell = (value: unknown): string => {
  const raw = typeof value === "string" || typeof value === "number" || typeof value === "boolean" ? String(value) : "";
  // Preserve formula-like text as text when a spreadsheet opens the CSV.
  const safe = typeof value === "string" && /^[\s\u0000-\u001f]*[=+\-@]|^[\t\r\n]/.test(raw) ? "'" + raw : raw;
  return '"' + safe.replaceAll('"', '""') + '"';
};

const read = (record: CellRecord, key: string): unknown => {
  return key.split(".").reduce<unknown>((value, part) =>
    value && typeof value === "object" ? (value as CellRecord)[part] : undefined, record);
};

const download = async () => {
  if (busy.value) return;
  busy.value = true;
  try {
    const results: CellRecord[] = [];
    const pageSize = 100;
    for (let page = 1; page <= 25; page++) {
      const data = await $fetch<{ items: CellRecord[]; total: number }>(`/api/proxy/${props.endpoint}`, {
        query: { ...props.filters, page, pageSize },
      });
      if (data.total > 2500) {
        toast.add({ title: "พบมากกว่า 2,500 รายการ กรุณาเพิ่มตัวกรองก่อนส่งออก", color: "warning" });
        return;
      }
      results.push(...data.items);
      if (results.length >= data.total || data.items.length < pageSize) break;
    }
    const { fields } = props;
    const lines = [fields.map(field => csvCell(field.label)).join(","),
      ...results.map(row => fields.map(field => csvCell(read(row, field.key))).join(","))];
    const url = URL.createObjectURL(new Blob(["\uFEFF", lines.join("\r\n")], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `${props.filename}.csv`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  } catch {
    toast.add({ title: "ส่งออก CSV ไม่สำเร็จ", color: "error" });
  } finally {
    busy.value = false;
  }
};
</script>
