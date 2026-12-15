<template>
  <div class="space-y-5">
    <PageHeader title="ตั้งค่าและสิทธิ์" subtitle="ข้อมูลบริษัท ผู้ใช้ และสิทธิ์การมองเห็นของแต่ละบทบาท" />
    <UTabs v-model="tab" :items="tabs" :content="false" variant="link" class="w-full" :ui="{ list: 'overflow-x-auto overflow-y-hidden' }" />
    <SettingsCompany v-if="tab === 'company'" />
    <SettingsUsers v-else-if="tab === 'users'" />
    <SettingsRoles v-else />
  </div>
</template>

<script setup lang="ts">
useHead({ title: "ตั้งค่าและสิทธิ์" });
const route = useRoute();
const router = useRouter();
const tabs = [
  { label: "บริษัท", value: "company", icon: "solar:buildings-linear" },
  { label: "ผู้ใช้", value: "users", icon: "solar:users-group-two-rounded-linear" },
  { label: "บทบาทและสิทธิ์", value: "roles", icon: "solar:shield-keyhole-linear" },
];
const tab = computed({
  get: () => tabs.find((item) => item.value === route.query.tab)?.value ?? "company",
  set: (value: string | number) => { void router.replace({ query: { tab: value } }); },
});
</script>
