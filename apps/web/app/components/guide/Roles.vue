<template>
  <UPageGrid class="gap-4 sm:gap-4 lg:gap-4">
    <UPageCard v-for="role in GUIDE_ROLES" :key="role.name" :icon="role.icon" :title="role.name" :description="role.work" :to="`#${role.start}`" :ui="{ root: 'rounded-2xl', container: 'p-5 sm:p-5', leadingIcon: 'size-7' }">
      <template #footer>
        <span class="flex items-center gap-1.5 text-sm font-medium text-primary">{{ sectionLabel(role.start) }}<UIcon name="solar:arrow-right-linear" class="size-4" /></span>
      </template>
    </UPageCard>
  </UPageGrid>
</template>

<script setup lang="ts">
import { GUIDE_ROLES, GUIDE_SECTIONS } from "~/config/guide";

const sectionLabel = (id: string) => `เริ่มที่ ${GUIDE_SECTIONS.find((section) => section.id === id)?.label ?? id}`;
</script>
