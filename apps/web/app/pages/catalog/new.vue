<template>
  <div class="space-y-6">
    <PageHeader :title="t('catalog.create')" subtitle="ข้อมูลสินค้า แล้วเพิ่มสภาพสินค้าพร้อมรูป ราคา และจำนวน" />
    <EquipmentProductForm @saved="(id) => router.push(`/catalog/${id}`)" @cancel="router.push('/catalog')" />
  </div>
</template>

<script setup lang="ts">
const { t } = useI18n();
const router = useRouter();
</script>
