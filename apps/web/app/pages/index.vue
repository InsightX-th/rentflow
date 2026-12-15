<template>
  <div class="flex min-h-screen items-center justify-center bg-default">
    <UIcon name="solar:loader-linear" class="h-8 w-8 animate-spin text-primary" />
  </div>
</template>

<script setup lang="ts">
definePageMeta({ layout: false });
await navigateTo("/dashboard", { replace: true });
</script>
