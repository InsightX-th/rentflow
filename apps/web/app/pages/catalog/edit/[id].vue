<template>
  <div class="space-y-6">
    <PageHeader :title="t('catalog.edit')" subtitle="แก้ข้อมูลสินค้าและทุกสภาพในหน้าเดียว" />
    <EquipmentProductForm :key="id" :product-id="id" @saved="(saved) => router.push(`/catalog/${saved}`)" @cancel="router.push(`/catalog/${id}`)" />
  </div>
</template>

<script setup lang="ts">
const { t } = useI18n();
const router = useRouter();
const route = useRoute();
const id = computed(() => String(route.params.id ?? ""));
</script>
