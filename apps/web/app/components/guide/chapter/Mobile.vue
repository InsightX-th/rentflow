<template>
  <GuideSection id="mobile" title="ทีมคลังและหน้างานใช้บนมือถือได้ ไม่ต้องติดตั้งแอป">
    <UCard as="figure" variant="soft" :ui="{ root: 'rounded-2xl', body: 'grid grid-cols-2 gap-4 p-3 sm:grid-cols-3 sm:p-4' }">
      <GuideShot name="70-m-dash" alt="แดชบอร์ดบนมือถือ" :width="780" :height="1560" />
      <GuideShot name="71-m-scan" alt="หน้าสแกนบนมือถือ" :width="780" :height="1560" />
      <GuideShot name="72-m-projects" alt="รายการโปรเจกต์บนมือถือ" :width="780" :height="1560" />
      <figcaption class="col-span-full text-toned">
        <p>เปิดเว็บเดียวกันในเบราว์เซอร์มือถือ เมนูหลักอยู่แถบล่าง กด "สแกน" เลือกโปรเจกต์และคลัง แล้วกด "เปิดกล้อง" ครั้งแรกให้กดอนุญาตใช้กล้อง</p>
      </figcaption>
    </UCard>
  </GuideSection>
</template>
