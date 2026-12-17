<template>
  <UPageHero
    as="header"
    orientation="horizontal"
    description="ทำตามทีละขั้นได้เลย ทุกขั้นมีภาพหน้าจอจริง หมายเลขสีชมพูในภาพตรงกับคำอธิบายใต้ภาพ กดที่ภาพเพื่อขยาย"
    :links="[{ label: 'เริ่มจากเข้าสู่ระบบ', to: '#login', color: 'primary' }]"
    class="backdrop"
    :ui="{
      container: 'max-w-7xl gap-8 py-8 sm:gap-y-8 sm:py-12 md:grid md:grid-cols-[minmax(0,4fr)_minmax(0,7fr)] md:items-center lg:gap-11 lg:py-14 lg:grid-cols-[minmax(0,4fr)_minmax(0,7fr)]',
      headline: 'mb-5 flex items-center gap-3 text-lg font-semibold text-highlighted',
      title: 'text-4xl/snug font-bold tracking-normal text-highlighted sm:text-4xl/snug lg:text-[3.35rem]/snug',
      description: 'mt-3 max-w-lg text-[17px]/7 text-toned sm:text-[17px]/7',
      footer: 'mt-6',
    }"
  >
    <template #headline>
      <img src="/brand/logo.svg" alt="" width="40" height="40" class="rounded-[10px]">
      คู่มือเริ่มต้น
      <!-- Both icons are in the page and CSS picks one, because the server cannot know the reader's theme. -->
      <UButton color="neutral" variant="outline" size="lg" square class="ms-auto md:ms-2" aria-label="สลับโหมดสว่างและมืด" @click="toggleTheme">
        <UIcon name="solar:moon-linear" class="size-5 dark:hidden" />
        <UIcon name="solar:sun-2-linear" class="hidden size-5 dark:block" />
      </UButton>
    </template>
    <!-- Thai has no spaces to break at, so each phrase is kept whole. -->
    <template #title>
      <span class="inline-block">เริ่มใช้ RentFlow</span>
      <span class="inline-block">ตั้งแต่ตั้งค่า</span><span class="inline-block">จนปิดงานแรก</span>
    </template>
    <img src="/guide/img/hero-devices.webp" alt="แดชบอร์ดของ RentFlow บนโน้ตบุ๊กและมือถือ" width="1824" height="980" class="h-auto w-full">
  </UPageHero>
</template>

<script setup lang="ts">
const colorMode = useColorMode();
const toggleTheme = () => { colorMode.preference = colorMode.value === "dark" ? "light" : "dark"; };
</script>

<style scoped>
/* The brand blue and purple of the dashboard, as a glow over the same shell the app uses. */
.backdrop {
  background:
    radial-gradient(46rem 26rem at 88% 20%, color-mix(in oklab, var(--ui-primary) var(--glow), transparent), transparent 70%),
    radial-gradient(34rem 18rem at 45% 115%, color-mix(in oklab, #781eaa var(--glow), transparent), transparent 70%);
  --glow: 20%;
}
.dark .backdrop { --glow: 50%; }
</style>
