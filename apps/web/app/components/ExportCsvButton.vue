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
    saveCsv(props.filename, fields.map((field) => field.label), results.map((row) => fields.map((field) => read(row, field.key))));
  } catch {
    toast.add({ title: "ส่งออก CSV ไม่สำเร็จ", color: "error" });
  } finally {
    busy.value = false;
  }
};
</script>
