<template>
  <div class="space-y-4">
    <PageHeader title="สแกน QR / บาร์โค้ด" subtitle="ค้นหา เบิกออก และรับคืน ด้วยกล้อง เครื่องสแกน USB หรือพิมพ์รหัส">
      <template v-if="can('inventory')" #actions>
        <UButton to="/scanner/labels" variant="outline" color="neutral" icon="solar:printer-linear">พิมพ์ฉลาก</UButton>
        <UButton to="/warehouse" variant="outline" color="neutral" icon="solar:garage-linear">งานคลัง</UButton>
      </template>
    </PageHeader>
    <UTabs v-model="mode" :items="modes" :content="false" size="lg" class="w-full sm:max-w-md" />
    <EquipmentScanner v-if="mode === 'find'" mode="qr" />
    <ScanSession v-else :key="mode" :direction="mode === 'out' ? 'OUT' : 'IN'" />
  </div>
</template>

<script setup lang="ts">
useHead({ title: "สแกน QR / บาร์โค้ด" });
const { can } = useCan();
const route = useRoute();
const modes = [
  { label: "ค้นหา", value: "find", icon: "solar:magnifier-linear" },
  { label: "เบิกออก", value: "out", icon: "solar:upload-linear" },
  { label: "รับคืน", value: "in", icon: "solar:download-linear" },
];
const mode = computed({
  get: () => modes.find((item) => item.value === route.query.mode)?.value ?? "find",
  set: (value: string | number) => { void navigateTo({ query: value === "find" ? {} : { mode: value } }, { replace: true }); },
});
</script>
