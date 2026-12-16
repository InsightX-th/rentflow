<template>
  <section class="panel p-5">
    <ErrorState v-if="error" message="โหลดกิจกรรมไม่สำเร็จ" @retry="refresh()" />
    <p v-else-if="!rows.length" class="text-sm text-muted">ยังไม่มีกิจกรรม</p>
    <ol v-else class="space-y-4 border-l-2 border-default pl-5">
      <li v-for="row in rows" :key="row.id" class="relative text-sm">
        <i class="absolute -left-[1.7rem] top-1 size-3 rounded-full bg-primary ring-4 ring-(--panel)" />
        <p><b class="font-semibold">{{ row.user?.name ?? "ระบบ" }}</b> {{ operationLabels[row.action] ?? row.action }}{{ operationLabels[row.entity ?? ""] ?? row.entity }}</p>
        <p class="text-xs text-muted">{{ formatDateTime(row.createdAt) }}</p>
      </li>
    </ol>
  </section>
</template>

<script setup lang="ts">
import { operationLabels } from "~/config/operations";

const props = defineProps<{ projectId: string }>();
const { formatDateTime } = useFormat();
const { data: rows, error, refresh } = await useFetch<{ id: string; action: string; entity: string | null; createdAt: string; user: { name: string } | null }[]>(
  `/api/proxy/projects/${props.projectId}/activity`, { default: () => [] });
</script>
