<template>
  <nav class="flex-1 space-y-5 overflow-y-auto overscroll-contain px-2.5 pb-4" :aria-label="t('nav.menu')">
    <div v-for="section in sections" :key="section.key">
      <p v-if="!collapsed" class="mb-1 px-2.5 text-[11px] font-medium text-muted">{{ t(section.key) }}</p>
      <hr v-else class="mx-2 mb-2 border-default">
      <ul class="space-y-0.5">
        <li v-for="entry in section.items" :key="entry.to">
          <UTooltip :text="t(entry.key)" :disabled="!collapsed" :content="{ side: 'right' }">
            <NuxtLink
              :to="entry.to"
              :aria-current="active?.to === entry.to ? 'page' : undefined"
              :aria-label="collapsed ? t(entry.key) : undefined"
              class="flex min-h-11 items-center gap-3 rounded-xl border px-2.5 text-sm transition-colors lg:min-h-9"
              :class="[
                collapsed && 'justify-center',
                active?.to === entry.to
                  ? 'border-default bg-elevated font-semibold text-highlighted shadow-xs'
                  : 'border-transparent text-toned hover:bg-elevated/60 hover:text-highlighted',
              ]"
            >
              <UIcon :name="entry.icon" class="size-5 shrink-0" :class="active?.to === entry.to && 'text-primary'" />
              <span v-if="!collapsed" class="flex-1 truncate">{{ t(entry.key) }}</span>
              <span
                v-if="!collapsed && entry.badge && badges?.[entry.badge]"
                class="min-w-6 rounded-full px-1.5 py-0.5 text-center text-[11px] font-semibold tabular-nums"
                :class="active?.to === entry.to ? 'bg-primary text-white' : 'bg-accented text-toned'"
              >{{ badges[entry.badge] }}</span>
            </NuxtLink>
          </UTooltip>
        </li>
      </ul>
    </div>
  </nav>
</template>

<script setup lang="ts">
import { maySee, navigation, navItemFor } from "~/config/navigation";

defineProps<{ collapsed?: boolean; badges?: Record<string, number> | null }>();

const { t } = useI18n();
const { can } = useCan();
const route = useRoute();

const active = computed(() => navItemFor(route.path));
const sections = computed(() => navigation
  .map((section) => ({ ...section, items: section.items.filter((entry) => maySee(entry, can)) }))
  .filter((section) => section.items.length > 0));
</script>
