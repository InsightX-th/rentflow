<template>
  <UModal v-model:open="open" fullscreen :title="picture?.alt" :ui="{ content: 'max-w-none rounded-none sm:max-w-none', body: 'overflow-auto p-0 sm:p-0' }">
    <template #body>
      <img v-if="picture" :src="picture.src" :alt="picture.alt" class="mx-auto h-auto max-w-none" :class="picture.tall ? 'w-full sm:w-[min(68rem,100%)]' : 'w-[max(100%,56rem)] 2xl:w-[100rem]'">
    </template>
  </UModal>
</template>

<script setup lang="ts">
/** Full-size picture. Wide ones keep a readable width on phones and scroll sideways. */
const { picture, open } = useGuideViewer();
</script>
