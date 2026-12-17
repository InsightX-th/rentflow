<template>
  <!-- The sign-in history holds addresses and devices, so only an OWNER has the second tab. -->
  <div v-if="can(operations.signIns!.resource)" class="space-y-5">
    <PageHeader :title="config.title" :subtitle="config.subtitle" />
    <UTabs v-model="tab" :items="tabs" :content="false" variant="link" class="w-full" />
    <OperationsTable v-if="tab === 'activity'" :config="config" embedded />
    <template v-else>
      <OperationsTable v-if="!history" :config="operations.activeSessions!" embedded />
      <OperationsTable v-else :config="operations.signIns!" embedded />
      <div class="flex justify-end">
        <UButton variant="soft" color="neutral" :icon="history ? 'solar:users-group-rounded-linear' : 'solar:history-linear'" @click="history = !history">{{ history ? "ดูคนที่กำลังใช้งาน" : "ดูประวัติย้อนหลัง" }}</UButton>
      </div>
    </template>
  </div>
  <OperationsTable v-else :config="config" />
</template>

<script setup lang="ts">
import { operations } from "~/config/operations";

const config = operations.audit!;
const { can } = useCan();
const { tab, tabs } = useTabs([
  { label: "กิจกรรม", value: "activity", icon: "solar:history-linear" },
  { label: "การเข้าสู่ระบบ", value: "sign-ins", icon: "solar:login-3-linear" },
]);
const history = ref(false);
useHead({ title: config.title });
</script>
