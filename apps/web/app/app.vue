<template>
  <UApp :locale="locale === 'th' ? th : en">
    <NuxtLoadingIndicator color="var(--ui-primary)" />
    <NuxtLayout>
      <NuxtPage />
    </NuxtLayout>
  </UApp>
</template>

<script setup lang="ts">
import { en, th } from "@nuxt/ui/locale";

const { locale } = useI18n();
</script>
