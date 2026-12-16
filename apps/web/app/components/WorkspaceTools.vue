<template>
  <div class="flex items-center gap-1">
    <GlobalSearch v-if="wide" ref="search" class="mx-auto w-full max-w-md" />
    <template v-else>
      <UButton icon="solar:magnifier-linear" variant="ghost" color="neutral" size="lg" class="ml-auto" aria-label="ค้นหาทั่วระบบ" @click="show" />
      <!-- Phones have no room for the field beside the buttons, so it takes over the header while in use. -->
      <div v-if="searching" class="absolute inset-x-0 top-0 z-40 flex h-14 items-center gap-1 border-b border-default bg-default px-3">
        <GlobalSearch ref="search" class="min-w-0 flex-1" @done="searching = false" />
        <UButton variant="ghost" color="neutral" @click="searching = false">ปิด</UButton>
      </div>
    </template>
    <UButton icon="solar:book-2-linear" variant="ghost" color="neutral" size="lg" class="hidden sm:inline-flex" aria-label="คู่มือเริ่มต้น" @click="help = true" />
    <AlertsMenu />
    <UButton v-if="can('assistant', 'write')" icon="solar:magic-stick-3-linear" variant="soft" size="lg" class="shrink-0 whitespace-nowrap" aria-label="ผู้ช่วย AI" :aria-expanded="assistantOpen" @click="assistantOpen = !assistantOpen"><span class="hidden md:inline">ผู้ช่วย AI</span></UButton>
    <UModal v-model:open="help" title="คู่มือเริ่มต้น">
      <template #body>
        <ol class="list-decimal space-y-2 pl-5">
          <li>สร้างลูกค้าและโปรเจกต์ แล้วกำหนดช่วงวันใช้งาน</li>
          <li>เปิดโปรเจกต์ ไปที่แท็บอุปกรณ์ เลือกของที่ว่างในช่วงนั้น แล้วสร้างใบเสนอราคา</li>
          <li>สแกนเบิกของออกงาน และสแกนรับคืนเมื่อจบงาน</li>
          <li>ออกใบแจ้งหนี้จากแท็บการเงิน และบันทึกรับชำระ</li>
        </ol>
      </template>
    </UModal>
  </div>
</template>

<script setup lang="ts">
const { can } = useCan();
const { open: assistantOpen } = useAssistant();
const help = ref(false);
const searching = ref(false);
const search = useTemplateRef<{ focus: () => void }>("search");
const wide = ref(true);
const show = async () => {
  searching.value = true;
  await nextTick();
  search.value?.focus();
};
defineShortcuts({ meta_k: { usingInput: true, handler: () => { if (wide.value) search.value?.focus(); else void show(); } } });

let query: MediaQueryList | undefined;
const update = () => { wide.value = query?.matches ?? true; };
onMounted(() => {
  query = window.matchMedia("(min-width: 640px)");
  query.addEventListener("change", update);
  update();
});
onBeforeUnmount(() => query?.removeEventListener("change", update));
</script>
