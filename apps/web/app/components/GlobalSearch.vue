<template>
  <div ref="root" class="relative" @focusout="leave">
    <label class="flex h-10 items-center gap-2.5 rounded-xl border bg-muted px-3 text-sm" :class="open ? 'border-primary bg-panel ring-3 ring-primary/20' : 'border-default hover:border-accented'">
      <UIcon :name="busy ? 'solar:refresh-linear' : 'solar:magnifier-linear'" class="size-4.5 shrink-0 text-muted" :class="busy && 'animate-spin'" />
      <input
        ref="field" v-model="query" type="search" role="combobox" autocomplete="off" maxlength="100" placeholder="ค้นหาโปรเจกต์ ลูกค้า อุปกรณ์ เอกสาร…" aria-label="ค้นหาทั่วระบบ"
        aria-controls="global-search-results" :aria-expanded="showing" :aria-activedescendant="showing && hits[active] ? `search-hit-${active}` : undefined"
        class="min-w-0 flex-1 bg-transparent outline-none placeholder:text-muted [&::-webkit-search-cancel-button]:hidden"
        @focus="open = true" @keydown="keys"
      >
      <button v-if="query" type="button" class="grid size-6 shrink-0 place-items-center rounded-md text-muted hover:text-highlighted" aria-label="ล้างคำค้น" @click="clear"><UIcon name="solar:close-circle-linear" class="size-4.5" /></button>
      <span v-else class="hidden gap-1 md:flex" aria-hidden="true"><UKbd value="meta" /><UKbd>K</UKbd></span>
    </label>

    <div v-if="showing" id="global-search-results" role="listbox" aria-label="ผลการค้นหา" class="absolute inset-x-0 top-full z-50 mt-2 max-h-[min(30rem,70dvh)] overflow-y-auto rounded-xl border border-default bg-panel py-1.5 shadow-lg">
      <p v-if="fault" class="px-4 py-5 text-center text-sm text-error" role="alert">ค้นหาไม่สำเร็จ กรุณาลองใหม่</p>
      <p v-else-if="term.length < 2 || found !== term" class="px-4 py-5 text-center text-sm text-muted" role="status">{{ query.trim().length < 2 ? "พิมพ์อย่างน้อย 2 ตัวอักษร" : "กำลังค้นหา…" }}</p>
      <p v-else-if="!hits.length" class="px-4 py-5 text-center text-sm text-muted" role="status">ไม่พบ “{{ term }}”</p>
      <template v-else>
        <template v-for="(hit, index) in hits" :key="`${hit.type}:${hit.id}`">
          <p v-if="hit.type !== hits[index - 1]?.type" class="px-4 pb-1 pt-2.5 text-xs font-semibold text-muted" role="presentation">{{ kinds[hit.type].label }}</p>
          <NuxtLink :id="`search-hit-${index}`" :to="kinds[hit.type].to(hit)" role="option" tabindex="-1" :aria-selected="index === active" class="mx-1.5 flex min-h-11 items-center gap-3 rounded-lg px-2.5 py-1.5 text-sm" :class="index === active && 'bg-primary-soft'" @mousemove="active = index" @click="finish">
            <UIcon :name="kinds[hit.type].icon" class="size-5 shrink-0 text-muted" />
            <span class="min-w-0 flex-1 truncate font-medium text-highlighted">{{ hit.label }}</span>
            <span v-if="hit.detail" class="max-w-[45%] shrink-0 truncate text-xs text-muted">{{ hit.detail }}</span>
          </NuxtLink>
        </template>
      </template>
    </div>
  </div>
</template>

<script setup lang="ts">
type Kind = "projects" | "equipment" | "customers" | "quotations" | "contracts" | "invoices";
interface Hit { id: string; type: Kind; label: string; detail?: string }
const kinds: Record<Kind, { label: string; icon: string; to: (hit: Hit) => string }> = {
  projects: { label: "โปรเจกต์", icon: "solar:folder-with-files-linear", to: ({ id }) => `/projects/${id}` },
  customers: { label: "ลูกค้า", icon: "solar:buildings-linear", to: ({ id }) => `/customers/${id}` },
  equipment: { label: "อุปกรณ์", icon: "solar:box-minimalistic-linear", to: ({ id }) => `/catalog/${id}` },
  quotations: { label: "ใบเสนอราคา", icon: "solar:document-text-linear", to: ({ id }) => `/quotations?open=${id}` },
  contracts: { label: "สัญญาเช่า", icon: "solar:document-add-linear", to: ({ label }) => `/contracts?q=${encodeURIComponent(label)}` },
  invoices: { label: "ใบแจ้งหนี้", icon: "solar:bill-list-linear", to: ({ id }) => `/invoices/${id}` },
};

const emit = defineEmits<{ done: [] }>();
const root = useTemplateRef<HTMLElement>("root");
const field = useTemplateRef<HTMLInputElement>("field");
const open = ref(false);
const query = ref("");
const term = useDebounced(query, 250);
const hits = ref<Hit[]>([]);
/** The words the results on screen belong to. */
const found = ref("");
const busy = ref(false);
const fault = ref(false);
const active = ref(0);
const showing = computed(() => open.value && query.value.trim().length > 0);

watch(term, async (wanted) => {
  fault.value = false;
  if (wanted.length < 2) return;
  busy.value = true;
  try {
    const result = await $fetch<Hit[]>("/api/proxy/workspace/search", { query: { q: wanted } });
    if (term.value !== wanted) return;
    const order = Object.keys(kinds);
    hits.value = result.sort((a, b) => order.indexOf(a.type) - order.indexOf(b.type));
    found.value = wanted;
    active.value = 0;
  } catch {
    if (term.value === wanted) fault.value = true;
  } finally {
    if (term.value === wanted) busy.value = false;
  }
});

const clear = () => {
  query.value = "";
  field.value?.focus();
};
const finish = () => {
  open.value = false;
  query.value = "";
  field.value?.blur();
  emit("done");
};
const leave = (event: FocusEvent) => { if (!root.value?.contains(event.relatedTarget as Node | null)) open.value = false; };
const keys = (event: KeyboardEvent) => {
  // Enter and arrows also belong to the input method while a word is being composed.
  if (event.isComposing) return;
  const count = hits.value.length;
  if (event.key === "Escape") {
    open.value = false;
    field.value?.blur();
    emit("done");
  } else if ((event.key === "ArrowDown" || event.key === "ArrowUp") && count) {
    event.preventDefault();
    active.value = (active.value + (event.key === "ArrowDown" ? 1 : count - 1)) % count;
    void nextTick(() => document.getElementById(`search-hit-${active.value}`)?.scrollIntoView({ block: "nearest" }));
  } else if (event.key === "Enter" && showing.value && found.value === query.value.trim()) {
    const hit = hits.value[active.value];
    if (!hit) return;
    void navigateTo(kinds[hit.type].to(hit));
    finish();
  }
};
defineExpose({ focus: () => field.value?.focus() });
</script>
