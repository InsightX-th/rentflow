<template>
  <GuideSection id="help" title="ติดตรงไหน ดูตรงนี้ก่อน">
    <UAccordion :items="GUIDE_PROBLEMS" type="multiple" :unmount-on-hide="false" :ui="{ label: 'text-base font-medium', body: 'text-base/7 text-toned' }" />
    <p>ยังไม่หาย ให้ส่งภาพหน้าจอพร้อมข้อความที่ขึ้นและเวลาที่เกิดให้ผู้ดูแลระบบ เจ้าของระบบดูได้ว่าใครแก้อะไรเมื่อไรที่เมนู <b>ประวัติกิจกรรม</b></p>
  </GuideSection>
</template>

<script setup lang="ts">
import { GUIDE_PROBLEMS } from "~/config/guide";
</script>
