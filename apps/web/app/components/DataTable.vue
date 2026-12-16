<template>
  <section class="panel overflow-hidden">
    <div class="flex flex-wrap items-center gap-2 border-b border-default p-3">
      <slot name="toolbar" />
      <span class="ml-auto text-xs text-muted tabular-nums">{{ total ?? rows.length }} รายการ</span>
      <UDropdownMenu :items="columnItems" :content="{ align: 'end' }">
        <UButton variant="soft" color="neutral" icon="solar:slider-vertical-linear" class="hidden md:inline-flex">คอลัมน์</UButton>
      </UDropdownMenu>
      <slot name="tools" />
    </div>

    <div v-if="loading && !rows.length" class="space-y-2 p-3"><USkeleton v-for="n in 5" :key="n" class="h-12 w-full rounded-xl" /></div>
    <EmptyState v-else-if="!rows.length" :title="emptyTitle ?? 'ไม่พบรายการ'" class="border-0"><slot name="empty" /></EmptyState>

    <template v-else>
      <div class="hidden overflow-x-auto md:block" :class="loading && 'opacity-60'">
        <table class="w-full text-sm">
          <thead class="bg-muted text-left text-xs text-muted">
            <tr>
              <th
                v-for="column in shown"
                :key="column.key"
                scope="col"
                class="whitespace-nowrap px-3 py-2.5 font-medium"
                :class="column.align === 'right' && 'text-right'"
                :aria-sort="sort.key === column.key ? (sort.desc ? 'descending' : 'ascending') : undefined"
              >
                <button v-if="column.value" type="button" class="inline-flex items-center gap-1 hover:text-highlighted" @click="toggleSort(column.key)">
                  {{ column.label }}
                  <UIcon :name="sort.key !== column.key ? 'solar:sort-vertical-linear' : sort.desc ? 'solar:alt-arrow-down-linear' : 'solar:alt-arrow-up-linear'" class="size-3.5 opacity-60" />
                </button>
                <template v-else>{{ column.label }}</template>
              </th>
              <th v-if="$slots.actions" scope="col" class="px-3 py-2.5"><span class="sr-only">จัดการ</span></th>
            </tr>
          </thead>
          <tbody class="divide-y divide-default">
            <tr v-for="row in sorted" :key="row.id" class="hover:bg-muted/60">
              <td v-for="column in shown" :key="column.key" class="max-w-80 px-3 py-2.5" :class="column.align === 'right' && 'text-right tabular-nums'">
                <slot :name="`cell-${column.key}`" :row="row"><span :class="isCode(text(column, row)) && 'whitespace-nowrap'">{{ text(column, row) }}</span></slot>
              </td>
              <td v-if="$slots.actions" class="whitespace-nowrap px-3 py-1.5 text-right"><slot name="actions" :row="row" /></td>
            </tr>
          </tbody>
        </table>
      </div>

      <ul class="divide-y divide-default md:hidden" :class="loading && 'opacity-60'">
        <li v-for="row in sorted" :key="row.id" class="p-4">
          <div v-if="columns[0]" class="font-semibold text-highlighted">
            <slot :name="`cell-${columns[0].key}`" :row="row">{{ text(columns[0], row) }}</slot>
          </div>
          <dl class="mt-2 grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
            <div v-for="column in columns.slice(1)" :key="column.key" class="min-w-0">
              <dt class="text-xs text-muted">{{ column.label }}</dt>
              <dd class="break-words"><slot :name="`cell-${column.key}`" :row="row">{{ text(column, row) }}</slot></dd>
            </div>
          </dl>
          <div v-if="$slots.actions" class="mt-3 flex flex-wrap justify-end gap-2"><slot name="actions" :row="row" /></div>
        </li>
      </ul>
    </template>
    <div v-if="$slots.footer" class="px-3 pb-3"><slot name="footer" /></div>
  </section>
</template>

<script setup lang="ts" generic="T extends { id: string }">
import type { DropdownMenuItem } from "@nuxt/ui";
import type { DataColumn } from "~/types/table";

const props = defineProps<{ columns: DataColumn<T>[]; rows: T[]; total?: number; loading?: boolean; emptyTitle?: string }>();

defineSlots<{
  [cell: `cell-${string}`]: (scope: { row: T }) => unknown;
  actions?: (scope: { row: T }) => unknown;
  toolbar?: () => unknown;
  tools?: () => unknown;
  empty?: () => unknown;
  footer?: () => unknown;
}>();

const hidden = ref<string[]>([]);
const shown = computed(() => props.columns.filter((column) => !hidden.value.includes(column.key)));
const columnItems = computed<DropdownMenuItem[]>(() => props.columns.map((column) => ({
  label: column.label, type: "checkbox" as const, checked: !hidden.value.includes(column.key),
  disabled: shown.value.length === 1 && shown.value[0]?.key === column.key,
  onUpdateChecked: (checked: boolean) => {
    hidden.value = checked ? hidden.value.filter((key) => key !== column.key) : [...hidden.value, column.key];
  },
  onSelect: (event: Event) => event.preventDefault(),
})));

/** Document numbers and SKUs have no spaces but do have hyphens, where a browser would break them. */
const isCode = (value: string | number) => /^[\x21-\x7E]{1,24}$/.test(String(value));
const text = (column: DataColumn<T>, row: T) => {
  if (column.text) return column.text(row);
  const value = column.value?.(row);
  return value === null || value === undefined || value === "" ? "—" : value;
};

// ponytail: sorts the loaded page only; move to the API when users need to sort across pages.
const sort = reactive({ key: "", desc: false });
const toggleSort = (key: string) => {
  if (sort.key !== key) Object.assign(sort, { key, desc: false });
  else if (!sort.desc) sort.desc = true;
  else Object.assign(sort, { key: "", desc: false });
};
const sorted = computed(() => {
  const read = props.columns.find((column) => column.key === sort.key)?.value;
  if (!read) return props.rows;
  return [...props.rows].sort((a, b) => {
    const [x, y] = [read(a) ?? "", read(b) ?? ""];
    const order = typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y), "th", { numeric: true });
    return sort.desc ? -order : order;
  });
});
</script>
