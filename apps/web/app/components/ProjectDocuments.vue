<template>
  <section class="panel">
    <EmptyState v-if="!files.length" title="ยังไม่มีเอกสาร" description="เอกสารจะขึ้นที่นี่เมื่อจองอุปกรณ์ ออกใบเสนอราคา สัญญา หรือใบแจ้งหนี้" class="border-0" />
    <ul v-else class="divide-y divide-default">
      <li v-for="file in files" :key="file.path" class="flex items-center gap-3 px-4 py-3">
        <span class="grid size-10 shrink-0 place-items-center rounded-xl bg-primary-soft text-primary"><UIcon :name="file.icon" class="size-5" /></span>
        <div class="min-w-0 flex-1"><p class="text-sm font-medium">{{ file.kind }}</p><p class="truncate text-xs text-muted">{{ file.title }}</p></div>
        <StatusBadge v-if="file.status" :status="file.status" :kind="file.statusKind" class="hidden sm:inline-flex" />
        <UButton variant="soft" icon="solar:eye-linear" :aria-label="`ดู ${file.kind} ${file.title}`" @click="view(file.path, `${file.kind} ${file.title}`)">ดูเอกสาร</UButton>
      </li>
    </ul>
  </section>
</template>

<script setup lang="ts">
import type { ProjectDetail } from "~/types/api";

const props = defineProps<{ project: ProjectDetail }>();
const { view } = useDocument();
interface File { kind: string; title: string; path: string; icon: string; status?: string; statusKind?: "quotation" | "contract" | "invoice" }
const files = computed<File[]>(() => [
  ...(props.project.reservations.some((row) => row.status !== "CANCELLED")
    ? [{ kind: "ใบเช็กอุปกรณ์ออก–คืน", title: props.project.code, path: `projects/${props.project.id}/checklist/pdf`, icon: "solar:clipboard-check-linear" }] : []),
  ...props.project.quotations.map((row) => ({ kind: "ใบเสนอราคา", title: `${row.number} · ${row.title}`, path: `rentals/quotations/${row.id}/pdf`, icon: "solar:document-text-linear", status: row.status, statusKind: "quotation" as const })),
  ...props.project.contracts.map((row) => ({ kind: "สัญญาเช่า", title: `${row.number} · ${row.title}`, path: `rentals/contracts/${row.id}/pdf`, icon: "solar:document-add-linear", status: row.status, statusKind: "contract" as const })),
  ...(props.project.invoices ?? []).map((row) => ({ kind: "ใบแจ้งหนี้", title: row.number, path: `invoices/${row.id}/pdf`, icon: "solar:bill-list-linear", status: row.status, statusKind: "invoice" as const })),
]);
</script>
