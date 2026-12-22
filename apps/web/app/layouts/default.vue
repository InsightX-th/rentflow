<template>
  <div class="flex h-dvh overflow-hidden bg-shell print:block print:h-auto print:overflow-visible print:bg-white">
    <a href="#main" class="sr-only z-50 rounded-xl bg-primary px-4 py-2 text-white focus:not-sr-only focus:fixed focus:left-3 focus:top-3">ข้ามไปเนื้อหา</a>

    <aside class="hidden shrink-0 flex-col transition-[width] duration-200 lg:flex print:hidden" :class="collapsed ? 'w-[4.5rem]' : 'w-64'">
      <div class="flex h-16 items-center gap-1 px-3.5" :class="collapsed && 'justify-center'">
        <AppLogo v-if="!collapsed" class="flex-1" />
        <UButton
          :icon="collapsed ? 'solar:sidebar-minimalistic-bold' : 'solar:sidebar-minimalistic-linear'"
          variant="ghost"
          color="neutral"
          size="sm"
          :aria-label="collapsed ? t('nav.expand') : t('nav.collapse')"
          :aria-expanded="!collapsed"
          @click="collapsed = !collapsed"
        />
      </div>
      <SideNav :collapsed="collapsed" :badges="badges" />
    </aside>

    <USlideover v-model:open="mobileOpen" side="left" :title="t('nav.menu')" :ui="{ content: 'max-w-[19rem] bg-shell', body: 'flex p-0 sm:p-0', header: 'min-h-16' }">
      <template #title><AppLogo /></template>
      <template #body><SideNav :badges="badges" class="pt-3" /></template>
    </USlideover>

    <div class="flex min-w-0 flex-1 flex-col overflow-hidden bg-default lg:my-2 lg:mr-2 lg:rounded-2xl lg:border lg:border-default print:m-0 print:block print:overflow-visible print:border-0 print:bg-white">
      <header class="relative flex h-14 shrink-0 items-center gap-2 border-b border-default px-3 sm:px-4 lg:h-16 print:hidden">
        <UButton icon="solar:hamburger-menu-linear" variant="ghost" color="neutral" size="lg" class="lg:hidden" :aria-label="t('nav.menu')" @click="mobileOpen = true" />
        <AppLogo collapsed class="lg:hidden" />
        <CompanyMenu />
        <WorkspaceTools class="min-w-0 flex-1" />
        <ThemeToggle />
        <UserMenu />
      </header>

      <main id="main" ref="main" tabindex="-1" class="flex-1 overflow-y-auto outline-none print:overflow-visible">
        <div class="mx-auto w-full max-w-(--ui-container) p-4 pb-24 sm:p-6 sm:pb-24 lg:pb-8 print:p-0">
          <slot />
        </div>
      </main>

      <nav class="grid shrink-0 grid-flow-col auto-cols-fr border-t border-default bg-panel pb-[env(safe-area-inset-bottom)] lg:hidden print:hidden" aria-label="เมนูลัด">
        <NuxtLink
          v-for="entry in shortcuts"
          :key="entry.to"
          :to="entry.to"
          class="flex min-h-14 flex-col items-center justify-center gap-0.5 text-xs"
          :class="active?.to === entry.to ? 'font-semibold text-primary' : 'text-muted'"
          :aria-current="active?.to === entry.to ? 'page' : undefined"
        >
          <UIcon :name="entry.icon" class="size-6" />
          {{ entry.label }}
        </NuxtLink>
        <button type="button" class="flex min-h-14 flex-col items-center justify-center gap-0.5 text-xs text-muted" @click="mobileOpen = true">
          <UIcon name="solar:hamburger-menu-linear" class="size-6" />
          {{ t("nav.menu") }}
        </button>
      </nav>
    </div>

    <DocumentViewer />
    <MailPreferences />
    <ConnectedApps />

    <!-- Beside the page where there is room for both, over it where there is not. -->
    <template v-if="can('assistant', 'write')">
      <aside v-if="wide && assistantOpen" class="my-2 mr-2 flex w-96 shrink-0 overflow-hidden rounded-2xl border border-default bg-default print:hidden"><AssistantPanel /></aside>
      <USlideover v-else-if="!wide" v-model:open="assistantOpen" side="right" title="ผู้ช่วย AI" :close="false" :ui="{ content: 'max-w-md', header: 'sr-only', body: 'flex p-0 sm:p-0' }"><template #body><AssistantPanel /></template></USlideover>
    </template>
  </div>
</template>

<script setup lang="ts">
import { maySee, navItemFor } from "~/config/navigation";

const { t } = useI18n();
const { can } = useCan();
const route = useRoute();
const request = useRequestFetch();

const collapsed = useCookie<boolean>("rentflow_sidebar", { default: () => false, sameSite: "lax" });
const mobileOpen = ref(false);
const { open: assistantOpen } = useAssistant();
const wide = ref(true);
onMounted(() => {
  const query = window.matchMedia("(min-width: 1280px)");
  const update = () => { wide.value = query.matches; };
  update();
  query.addEventListener("change", update);
  onScopeDispose(() => query.removeEventListener("change", update));
});
const main = ref<HTMLElement>();

await useAsyncData("brand", () => request<{ name: string; logo: string | null }>("/api/proxy/workspace/brand").catch(() => null));
const { data: badges, refresh } = await useAsyncData("badges", () =>
  request<Record<string, number>>("/api/proxy/workspace/badges").catch(() => null));

watch(() => route.path, () => {
  mobileOpen.value = false;
  main.value?.scrollTo({ top: 0 });
  void refresh();
});

const active = computed(() => navItemFor(route.path));
const shortLabels: Record<string, string> = { "/dashboard": "หน้าหลัก", "/projects": "โปรเจกต์", "/scanner": "สแกน", "/tasks": "งาน" };
const shortcuts = computed(() => Object.entries(shortLabels).flatMap(([path, label]) => {
  const entry = navItemFor(path);
  return entry && maySee(entry, can) ? [{ ...entry, label }] : [];
}));
</script>
