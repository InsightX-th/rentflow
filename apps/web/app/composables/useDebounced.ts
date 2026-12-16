import type { Ref } from "vue";

/** Follows `source` once it has been still for `wait` milliseconds. */
export const useDebounced = (source: Ref<string>, wait = 300) => {
  const settled = ref(source.value);
  let timer: ReturnType<typeof setTimeout> | undefined;
  watch(source, (value) => {
    clearTimeout(timer);
    timer = setTimeout(() => { settled.value = value.trim(); }, wait);
  });
  onScopeDispose(() => clearTimeout(timer));
  return settled;
};
