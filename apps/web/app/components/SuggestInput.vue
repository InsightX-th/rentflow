<template>
  <UInputMenu
    v-model="model"
    v-model:search-term="term"
    :items="choices"
    create-item
    :placeholder="placeholder"
    class="w-full"
    @create="pick"
    @update:open="(isOpen: boolean) => { if (!isOpen) keepTyped() }"
  />
</template>

<script setup lang="ts">
/**
 * Text field that drops down the values already in use and still accepts a new one,
 * so the same brand or category is not typed in several spellings.
 */
const props = defineProps<{ items: readonly string[]; placeholder?: string }>();
const model = defineModel<string>({ default: "" });
const term = ref("");
const added = ref<string[]>([]);
const choices = computed(() => [...new Set([...props.items, ...added.value, ...(model.value ? [model.value] : [])])]);

const pick = (value: string) => {
  const clean = value.trim();
  if (!clean) return;
  added.value = [...added.value, clean];
  model.value = clean;
};
/** A value typed and left without pressing Enter still counts. */
const keepTyped = () => {
  if (term.value.trim() && term.value.trim() !== model.value) pick(term.value);
};
</script>
