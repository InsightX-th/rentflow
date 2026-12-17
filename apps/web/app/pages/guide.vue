<template>
  <div class="min-h-screen bg-shell pb-8">
    <GuideHero />
    <GuideStages />
    <UContainer class="max-w-7xl lg:grid lg:grid-cols-[14rem_minmax(0,1fr)] lg:gap-8">
      <GuideContents />
      <main class="mt-2 min-w-0 divide-y divide-default rounded-2xl border border-default bg-default px-4 text-base/7 text-default sm:px-6 lg:mt-8 lg:px-8">
        <GuideChapterWho />
        <GuideChapterLogin />
        <GuideChapterScreen />
        <GuideChapterSetup />
        <GuideChapterProducts />
        <GuideChapterProject />
        <GuideChapterQuote />
        <GuideChapterDeposit />
        <GuideChapterTeam />
        <GuideChapterCheckout />
        <GuideChapterReturn />
        <GuideChapterClose />
        <GuideChapterDaily />
        <GuideChapterMobile />
        <GuideChapterHelp />
      </main>
    </UContainer>
    <GuideViewer />
  </div>
</template>

<script setup lang="ts">
// Readable without an account: people who cannot sign in yet need it most. Keep real data out of the pictures.
definePageMeta({ layout: false, public: true });
useHead({ title: "คู่มือเริ่มต้น RentFlow" });
</script>
