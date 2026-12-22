<template>
  <div class="space-y-5">
    <PageHeader title="ตั้งค่าและสิทธิ์" subtitle="ข้อมูลบริษัท คลัง กฎราคา ผู้ใช้ สิทธิ์ อีเมล การเก็บประวัติ และผู้ช่วย AI" />
    <UTabs v-model="tab" :items="tabs" :content="false" variant="link" class="w-full" :ui="{ trigger: 'cursor-pointer' }" />
    <SettingsCompany v-if="tab === 'company'" />
    <SettingsWarehouses v-else-if="tab === 'warehouses'" />
    <SettingsRules v-else-if="tab === 'rules'" />
    <SettingsUsers v-else-if="tab === 'users'" />
    <SettingsRoles v-else-if="tab === 'roles'" />
    <SettingsMail v-else-if="tab === 'mail'" />
    <SettingsLogs v-else-if="tab === 'logs'" />
    <div v-else class="space-y-5"><SettingsAssistant /><SettingsSkills /></div>
  </div>
</template>

<script setup lang="ts">
useHead({ title: "ตั้งค่าและสิทธิ์" });
const { tab, tabs } = useTabs([
  { label: "บริษัท", value: "company", icon: "solar:buildings-linear" },
  { label: "คลังสินค้า", value: "warehouses", icon: "solar:garage-linear" },
  { label: "กฎการเช่า", value: "rules", icon: "solar:calculator-linear" },
  { label: "ผู้ใช้", value: "users", icon: "solar:users-group-two-rounded-linear" },
  { label: "บทบาทและสิทธิ์", value: "roles", icon: "solar:shield-keyhole-linear" },
  { label: "อีเมล", value: "mail", icon: "solar:letter-linear" },
  { label: "ประวัติ", value: "logs", icon: "solar:history-linear" },
  { label: "ผู้ช่วย AI", value: "assistant", icon: "solar:magic-stick-3-linear" },
]);
</script>
