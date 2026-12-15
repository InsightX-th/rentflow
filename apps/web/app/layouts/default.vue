<template>
  <div class="flex h-screen overflow-hidden bg-default">
    <!-- ── Sidebar (desktop) ─────────────────────────────── -->
    <aside
      class="hidden w-64 shrink-0 flex-col border-r border-default bg-elevated lg:flex"
    >
      <div class="flex h-16 items-center border-b border-default px-4">
        <AppLogo />
      </div>

      <nav class="flex-1 space-y-6 overflow-y-auto px-3 py-5">
        <div v-for="section in navSections" :key="section.key">
          <p
            class="mb-2 px-2.5 text-[13px] font-semibold leading-[18px] uppercase tracking-wider text-muted"
          >
            {{ t(section.key) }}
          </p>
          <ul class="space-y-0.5">
            <li v-for="item in section.items" :key="item.to">
              <NuxtLink
                :to="item.to"
                class="group relative flex items-center gap-3 rounded-xl px-2.5 py-2 text-sm transition-colors"
                :class="
                  isActive(item.to)
                    ? 'bg-primary-soft font-semibold text-primary'
                    : 'text-toned hover:bg-muted hover:text-default'
                "
              >
                <span
                  v-if="isActive(item.to)"
                  class="absolute left-0 top-1/2 h-5 w-1 -translate-y-1/2 rounded-r-full bg-primary"
                />
                <UIcon :name="item.icon" class="h-5 w-5 shrink-0" />
                <span class="truncate">{{ t(item.key) }}</span>
              </NuxtLink>
            </li>
          </ul>
        </div>

      </nav>

      <div class="border-t border-default p-3">
        <div class="flex items-center gap-2.5 rounded-xl px-2.5 py-2">
          <UAvatar
            :alt="user?.name || ''"
            size="sm"
            class="bg-primary-soft font-semibold text-primary"
          >
            {{ user?.name?.[0] ?? "?" }}
          </UAvatar>
          <div class="min-w-0 flex-1">
            <p class="truncate text-xs font-semibold text-default">{{ user?.name }}</p>
            <p class="truncate text-[10px] text-muted">
              {{ user?.role ? t(`roles.${user.role}`) : "" }}
            </p>
          </div>
        </div>
      </div>
    </aside>

    <!-- ── Sidebar (mobile drawer) ───────────────────────── -->
    <Teleport to="body">
      <Transition name="fade">
        <div
          v-if="mobileOpen"
          class="fixed inset-0 z-40 lg:hidden"
          role="dialog"
          aria-modal="true"
        >
          <div class="absolute inset-0 bg-black/40" @click="mobileOpen = false" />
          <aside
            class="absolute inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col border-r border-default bg-elevated shadow-xl"
          >
            <div class="flex h-16 items-center justify-between border-b border-default px-4">
              <AppLogo />
              <UButton
                icon="solar:close-linear"
                variant="ghost"
                color="neutral"
                size="sm"
                :aria-label="t('common.close')"
                @click="mobileOpen = false"
              />
            </div>
            <nav class="flex-1 space-y-6 overflow-y-auto px-3 py-5">
              <div v-for="section in navSections" :key="section.key">
                <p
                  class="mb-2 px-2.5 text-[13px] font-semibold leading-[18px] uppercase tracking-wider text-muted"
                >
                  {{ t(section.key) }}
                </p>
                <ul class="space-y-0.5">
                  <li v-for="item in section.items" :key="item.to">
                    <NuxtLink
                      :to="item.to"
                      class="flex items-center gap-3 rounded-xl px-2.5 py-2 text-sm transition-colors"
                      :class="
                        isActive(item.to)
                          ? 'bg-primary-soft font-semibold text-primary'
                          : 'text-toned hover:bg-muted hover:text-default'
                      "
                    >
                      <UIcon :name="item.icon" class="h-5 w-5 shrink-0" />
                      <span class="truncate">{{ t(item.key) }}</span>
                    </NuxtLink>
                  </li>
                </ul>
              </div>
            </nav>
          </aside>
        </div>
      </Transition>
    </Teleport>

    <!-- ── Main ──────────────────────────────────────────── -->
    <div class="flex min-w-0 flex-1 flex-col">
      <header
        class="flex h-16 shrink-0 items-center gap-2 border-b border-default bg-elevated px-4"
      >
        <UButton
          icon="solar:hamburger-menu-linear"
          variant="ghost"
          color="neutral"
          class="lg:hidden"
          :aria-label="t('nav.workspace')"
          @click="mobileOpen = true"
        />

        <div class="ml-auto flex items-center gap-1.5">
          <WorkspaceTools />
          <LocaleToggle />
          <ThemeToggle />
          <span class="mx-1 hidden h-6 w-px bg-default sm:block" />
          <UserMenu />
        </div>
      </header>

      <main class="flex-1 overflow-y-auto">
        <div class="mx-auto max-w-7xl p-4 md:p-6">
          <slot />
        </div>
      </main>
    </div>
  </div>
</template>

<script setup lang="ts">
import { visibleNavigation } from "~/config/navigation";

const { user } = useAuth();
const { t } = useI18n();
const route = useRoute();

const navSections = computed(() => visibleNavigation(user.value?.role));

const mobileOpen = ref(false);

watch(
  () => route.fullPath,
  () => {
    mobileOpen.value = false;
  },
);

const isActive = (to: string) => {
  return route.path === to || route.path.startsWith(to + "/");
};
</script>

<style scoped>
.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.2s ease;
}
.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}
</style>
