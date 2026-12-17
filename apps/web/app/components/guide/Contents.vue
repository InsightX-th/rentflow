<template>
  <nav aria-label="สารบัญ" class="sticky top-0 z-20 -mx-4 bg-shell px-4 py-2 sm:-mx-6 sm:px-6 lg:mx-0 lg:max-h-screen lg:self-start lg:overflow-y-auto lg:px-0 lg:py-9 print:hidden">
    <UDropdownMenu :items="items" :content="{ align: 'start' }" :ui="{ content: 'w-64' }">
      <UButton color="neutral" variant="outline" size="lg" block icon="solar:list-linear" trailing-icon="solar:alt-arrow-down-linear" :label="active?.label ?? 'สารบัญ'" class="lg:hidden" :ui="{ trailingIcon: 'ms-auto' }" />
    </UDropdownMenu>
    <UNavigationMenu :items="items" orientation="vertical" class="hidden lg:flex" :ui="{ link: 'py-2 text-sm' }" />
  </nav>
</template>

<script setup lang="ts">
import { GUIDE_SECTIONS } from "~/config/guide";

/** Section list: a side menu on wide screens, a sticky button that opens the same list on small ones. */
const current = ref("");
const active = computed(() => GUIDE_SECTIONS.find((section) => section.id === current.value));
const items = computed(() => GUIDE_SECTIONS.map(({ id, label, icon }) => ({ label, icon, to: `#${id}`, active: id === current.value })));

let observer: IntersectionObserver | undefined;
onMounted(() => {
  // A section counts as current while it crosses a band near the top of the window.
  observer = new IntersectionObserver((entries) => {
    for (const entry of entries) if (entry.isIntersecting) current.value = entry.target.id;
  }, { rootMargin: "-20% 0px -75% 0px" });
  for (const { id } of GUIDE_SECTIONS) {
    const section = document.getElementById(id);
    if (section) observer.observe(section);
  }
});
onBeforeUnmount(() => observer?.disconnect());
</script>
