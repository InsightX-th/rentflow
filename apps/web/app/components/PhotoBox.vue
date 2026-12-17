<template>
  <div class="space-y-2">
    <div v-if="photos.length" class="flex flex-wrap gap-2">
      <figure v-for="(photo, index) in photos" :key="photo.src" class="relative size-32 overflow-hidden rounded-lg border border-default">
        <img :src="photo.src" :alt="`${title} ${index + 1}`" class="size-full object-cover" loading="lazy">
        <span v-if="!photo.id" class="absolute left-1 top-1 rounded bg-elevated px-1.5 text-xs text-toned">ใหม่</span>
        <UButton class="absolute bottom-1 right-1" size="xs" color="error" variant="solid" icon="solar:trash-bin-trash-linear" :aria-label="`ลบ${title}`" @click="drop(index)" />
      </figure>
    </div>
    <label v-if="!single || !photos.length" class="flex cursor-pointer flex-col items-center gap-1 rounded-lg border border-dashed border-default p-4 text-center text-sm text-muted hover:border-primary" :class="single ? 'aspect-square w-full max-w-60 justify-center' : 'min-h-40 w-full justify-center'">
      <UIcon name="solar:gallery-add-linear" class="size-6 text-primary" />
      <span>{{ title }}</span>
      <span class="text-xs">PNG, JPG, WebP ไม่เกิน 10MB</span>
      <input type="file" accept="image/png,image/jpeg,image/webp" :multiple="!single" class="sr-only" :aria-label="title" @change="pick">
    </label>
    <p v-if="rejected" class="text-xs text-error">{{ rejected }}</p>
  </div>
</template>

<script setup lang="ts">
import type { FormPhoto } from "~/utils/equipment-media";

const MAX_BYTES = 10 * 1024 * 1024;
const TYPES = ["image/png", "image/jpeg", "image/webp"];

const props = defineProps<{ title: string; single?: boolean }>();
const photos = defineModel<FormPhoto[]>({ required: true });
/** Ids of saved photos the user took out; the form deletes them on save. */
const dropped = defineModel<string[]>("dropped", { required: true });
const rejected = ref("");

const pick = (event: Event) => {
  const input = event.target as HTMLInputElement;
  const files = [...(input.files ?? [])];
  input.value = "";
  const accepted = files.filter((file) => TYPES.includes(file.type) && file.size <= MAX_BYTES);
  rejected.value = accepted.length < files.length ? "บางไฟล์ไม่ได้เพิ่ม: รองรับเฉพาะ PNG, JPG, WebP ไม่เกิน 10MB" : "";
  const added = accepted.map((file) => ({ file, src: URL.createObjectURL(file) }));
  photos.value = props.single ? added.slice(0, 1) : [...photos.value, ...added];
};
const drop = (index: number) => {
  const [photo] = photos.value.slice(index, index + 1);
  if (photo?.id) dropped.value = [...dropped.value, photo.id];
  if (photo?.file) URL.revokeObjectURL(photo.src);
  photos.value = photos.value.filter((_, at) => at !== index);
};
onBeforeUnmount(() => photos.value.forEach((photo) => photo.file && URL.revokeObjectURL(photo.src)));
</script>
