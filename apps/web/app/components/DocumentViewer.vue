<template>
  <UModal :open="Boolean(shown)" :title="shown?.title" :ui="{ content: 'h-[calc(100dvh-2rem)] max-w-5xl', header: 'min-h-14 py-2', body: 'flex min-h-0 flex-1 p-0 sm:p-0' }" @update:open="(open) => { if (!open) shown = null; }">
    <template #actions>
      <div class="ml-auto flex gap-2 pr-10">
        <UButton v-if="file" :href="file.url" target="_blank" external variant="outline" color="neutral" icon="solar:square-top-down-linear" aria-label="เปิดในแท็บใหม่"><span class="hidden sm:inline">เปิดในแท็บใหม่</span></UButton>
        <UButton v-if="file && inline" class="hidden sm:inline-flex" variant="outline" color="neutral" icon="solar:printer-linear" @click="print">พิมพ์</UButton>
        <UButton v-if="file" :href="file.url" :download="file.name" external icon="solar:download-linear" aria-label="ดาวน์โหลด"><span class="hidden sm:inline">ดาวน์โหลด</span></UButton>
      </div>
    </template>
    <template #body>
      <div v-if="fault" class="m-auto p-6 text-center"><p class="mb-3 text-sm">{{ fault }}</p><UButton variant="soft" @click="load">ลองใหม่</UButton></div>
      <p v-else-if="!file" role="status" class="m-auto flex items-center gap-2 text-sm text-muted"><UIcon name="solar:refresh-linear" class="size-5 animate-spin" />กำลังจัดหน้าเอกสาร…</p>
      <iframe v-else-if="inline" ref="frame" :src="`${file.url}#toolbar=0&navpanes=0&view=FitH`" :title="shown?.title" class="w-full flex-1 border-0 bg-white" />
      <!-- Phone browsers show one page at most inside a page, so they get their own viewer. -->
      <div v-else class="m-auto p-6 text-center"><UIcon name="solar:document-text-linear" class="mx-auto mb-3 size-12 text-primary" /><p class="mb-4 text-sm text-muted">เอกสารพร้อมแล้ว</p><UButton :href="file.url" target="_blank" external size="lg" icon="solar:eye-linear">เปิดดูเอกสาร</UButton></div>
    </template>
  </UModal>
</template>

<script setup lang="ts">
const { shown } = useDocument();
const file = shallowRef<{ url: string; name: string }>();
const fault = ref("");
const inline = ref(true);
const frame = useTemplateRef<HTMLIFrameElement>("frame");

const clear = () => {
  if (file.value) URL.revokeObjectURL(file.value.url);
  file.value = undefined;
  fault.value = "";
};
/** Fetched first rather than pointed at by the frame, so a failure is a sentence and not a broken page. */
const load = async () => {
  clear();
  const wanted = shown.value;
  if (!wanted) return;
  try {
    const response = await fetch(`/api/proxy/${wanted.path}`);
    if (!response.ok) throw { data: await response.json().catch(() => null) as unknown };
    const url = URL.createObjectURL(new Blob([await response.arrayBuffer()], { type: "application/pdf" }));
    if (shown.value !== wanted) {
      URL.revokeObjectURL(url);
      return;
    }
    file.value = { url, name: /filename="([^"]+)"/.exec(response.headers.get("content-disposition") ?? "")?.[1] ?? "document.pdf" };
  } catch (cause) {
    if (shown.value === wanted) fault.value = apiError(cause, "สร้างเอกสารไม่สำเร็จ กรุณาลองใหม่");
  }
};
watch(shown, load);
onMounted(() => { inline.value = navigator.pdfViewerEnabled && window.matchMedia("(min-width: 640px)").matches; });
onBeforeUnmount(clear);

const print = () => frame.value?.contentWindow?.print();
</script>
