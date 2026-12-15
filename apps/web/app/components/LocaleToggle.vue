<template>
  <UButton
    variant="ghost"
    color="neutral"
    size="sm"
    icon="solar:global-linear"
    :aria-label="t('theme.language')"
    @click="setLocale(locale === 'th' ? 'en' : 'th')"
  >
    {{ locale === "th" ? "EN" : "ไทย" }}
  </UButton>
</template>

<script setup lang="ts">
const { locale, setLocale, t } = useI18n();
</script>
