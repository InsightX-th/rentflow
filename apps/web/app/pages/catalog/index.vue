<template>
  <div class="space-y-5">
    <PageHeader :title="t('catalog.title')" :subtitle="t('catalog.subtitle')">
      <template #actions>
        <UButton to="/catalog/collections" color="neutral" variant="soft">หมวดและแพ็กเกจ</UButton>
        <UButton v-if="canWrite" color="primary" icon="solar:add-linear" to="/catalog/new">
          {{ t("catalog.create") }}
        </UButton>
      </template>
    </PageHeader>

    <!-- Toolbar -->
    <div class="flex flex-wrap items-center gap-2">
      <UInput
        v-model="searchInput"
        :placeholder="t('catalog.searchPlaceholder')"
        icon="solar:magnifier-linear"
        class="w-full sm:w-72"
      />
      <USelect
        v-model="status"
        :items="statusOptions"
        :placeholder="t('common.status')"
        class="w-full sm:w-44"
        @update:model-value="onFilterChange"
      />
      <UButton
        variant="ghost"
        color="neutral"
        icon="solar:refresh-linear"
        :aria-label="t('common.retry')"
        @click="() => refresh()"
      />
    </div>

    <ErrorState v-if="error" :message="String(error)" @retry="refresh" />

    <div v-else-if="pending && !data" class="space-y-3">
      <USkeleton v-for="n in 5" :key="n" class="h-14 w-full rounded-xl" />
    </div>

    <EmptyState
      v-else-if="data && data.items.length === 0"
      :title="hasActiveFilters ? t('common.noFilterResults') : t('common.empty')"
      :description="hasActiveFilters ? undefined : t('common.emptyHint')"
    >
      <UButton
        v-if="hasActiveFilters"
        variant="outline"
        color="neutral"
        size="sm"
        icon="solar:refresh-linear"
        @click="clearFilters"
      >
        {{ t("common.clearFilters") }}
      </UButton>
      <UButton v-else-if="canWrite" color="primary" size="sm" to="/catalog/new">
        {{ t("catalog.create") }}
      </UButton>
    </EmptyState>

    <div v-else-if="data">
      <!-- Desktop table (≥640px) -->
      <div class="hidden overflow-hidden panel sm:block">
      <div class="overflow-x-auto">
        <table class="w-full text-sm">
          <thead>
            <tr class="border-b border-default bg-muted text-left text-xs text-muted">
              <th class="px-4 py-3 font-medium">{{ t("catalog.sku") }}</th>
              <th class="px-4 py-3 font-medium">{{ t("catalog.name") }}</th>
              <th class="px-4 py-3 font-medium">{{ t("catalog.brand") }}</th>
              <th class="px-4 py-3 font-medium">{{ t("catalog.category") }}</th>
              <th class="px-4 py-3 text-right font-medium">ค่าเช่า</th>
              <th class="px-4 py-3 text-right font-medium">{{ t("catalog.availableQty") }}</th>
              <th class="px-4 py-3 font-medium">{{ t("common.status") }}</th>
              <th v-if="canWrite" class="px-4 py-3 text-right font-medium">{{ t("common.actions") }}</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-default">
            <tr
              v-for="item in data.items"
              :key="item.id"
              class="cursor-pointer transition-colors hover:bg-muted/50"
              @click="router.push(`/catalog/${item.id}`)"
            >
              <td class="px-4 py-3 font-mono text-xs text-toned sm:whitespace-nowrap">{{ item.sku }}</td>
              <td class="px-4 py-3">
                <div class="flex items-center gap-3">
                  <img v-if="equipmentCover(item)" :src="equipmentCover(item)!" alt="" class="size-10 shrink-0 rounded-md object-cover" loading="lazy">
                  <div class="min-w-0">
                    <NuxtLink
                      :to="`/catalog/${item.id}`"
                      class="font-medium text-default underline-offset-2 hover:text-primary hover:underline"
                      @click.stop
                    >
                      {{ item.name }}
                    </NuxtLink>
                    <p v-if="conditionLine(item)" class="text-xs text-muted">{{ conditionLine(item) }}</p>
                  </div>
                </div>
              </td>
              <td class="px-4 py-3 text-toned">{{ item.brand }}</td>
              <td class="px-4 py-3 text-toned">{{ item.category }}</td>
              <td class="px-4 py-3 text-right"><PriceTag :daily-rate="item.dailyRate" :promo-rate="item.promoRate" :rate-type="item.rateType" /></td>
              <td class="px-4 py-3 text-right text-toned tabular-nums">
                {{ item.availableQty }} / {{ item.totalQty }}
              </td>
              <td class="px-4 py-3">
                <StatusBadge :status="item.status" kind="equipment" />
              </td>
              <td v-if="canWrite" class="px-4 py-3 text-right" @click.stop>
                <UDropdownMenu :items="moreMenuItems(item)">
                  <UButton
                    variant="ghost"
                    color="neutral"
                    size="sm"
                    icon="solar:menu-dots-linear"
                    :aria-label="t('common.more')"
                    :title="t('common.more')"
                  />
                </UDropdownMenu>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <div class="px-4 pb-4">
        <PaginationBar v-model:page="page" :page-size="PAGE_SIZE" :total="data.total" />
      </div>
      </div>

      <!-- Mobile list (<640px): two-line items -->
      <div class="space-y-2 sm:hidden">
        <div
          v-for="item in data.items"
          :key="item.id"
          class="panel p-4"
        >
          <div class="flex items-start justify-between gap-3">
            <div class="min-w-0">
              <NuxtLink
                :to="`/catalog/${item.id}`"
                class="block truncate font-medium text-default"
              >
                {{ item.name }}
              </NuxtLink>
              <p class="mt-0.5 truncate font-mono text-xs text-muted">
                {{ item.sku }} · {{ item.brand }}
              </p>
              <p v-if="conditionLine(item)" class="mt-0.5 text-xs text-muted">{{ conditionLine(item) }}</p>
            </div>
            <StatusBadge :status="item.status" kind="equipment" class="shrink-0" />
          </div>
          <div class="mt-3 flex items-center justify-between gap-2">
            <p class="min-w-0 text-sm">
              <PriceTag :daily-rate="item.dailyRate" :promo-rate="item.promoRate" :rate-type="item.rateType" />
              <span class="text-muted"> · {{ item.availableQty }}/{{ item.totalQty }}</span>
            </p>
            <UDropdownMenu v-if="canWrite" :items="moreMenuItems(item)">
              <UButton
                variant="ghost"
                color="neutral"
                size="sm"
                icon="solar:menu-dots-linear"
                :aria-label="t('common.more')"
                :title="t('common.more')"
              />
            </UDropdownMenu>
          </div>
        </div>
        <div class="px-1 pt-1">
          <PaginationBar v-model:page="page" :page-size="PAGE_SIZE" :total="data.total" />
        </div>
      </div>
    </div>

    <!-- ── Create / edit modal ───────────────────────────── -->

    <!-- ── Delete confirm ────────────────────────────────── -->
    <ConfirmDialog
      :open="deleteTarget !== null"
      :title="t('catalog.deleteEquipment')"
      :message="deleteTarget ? `${deleteTarget.name} — ${t('common.deleteConfirm')}` : ''"
      :loading="deleting"
      @confirm="onDelete"
      @cancel="deleteTarget = null"
    />
  </div>
</template>

<script setup lang="ts">
import type { DropdownMenuItem } from "@nuxt/ui";
import type { Equipment, Paginated } from "~/types/api";

const { t } = useI18n();
const { can } = useCan();
const api = useApi();
const toast = useToast();
const router = useRouter();

const PAGE_SIZE = 20;
const canWrite = computed(() => can("equipment", "write"));

const page = ref(1);
const searchInput = ref("");
const search = ref("");
const status = ref("ALL");

let searchTimer: ReturnType<typeof setTimeout> | undefined;
watch(searchInput, (value) => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => {
    search.value = value.trim();
    page.value = 1;
  }, 300);
});

const onFilterChange = () => {
  page.value = 1;
};

const statusOptions = computed(() => [
  { label: t("catalog.allStatuses"), value: "ALL" },
  ...["AVAILABLE", "RESERVED", "OUT", "MAINTENANCE", "RETIRED"].map((s) => ({
    label: t(`equipmentStatus.${s}`),
    value: s,
  })),
]);

const query = computed(() => ({
  page: page.value,
  pageSize: PAGE_SIZE,
  search: search.value || undefined,
  status: status.value === "ALL" ? undefined : status.value,
  rootOnly: true,
}));

const { data, pending, error, refresh } = await useFetch<Paginated<Equipment>>(
  "/api/proxy/equipment",
  { query },
);

/** Every condition of a product under its name, best first: "สภาพ 100% / สภาพ 80%". */
const conditionLine = (item: Equipment): string =>
  [item, ...(item.variants ?? [])]
    .map((row) => row.conditionPercent)
    .filter((percent): percent is number => percent != null)
    .sort((a, b) => b - a)
    .map((percent) => `สภาพ ${percent}%`)
    .join(" / ");

const hasActiveFilters = computed(
  () => search.value !== "" || status.value !== "ALL",
);

const clearFilters = () => {
  searchInput.value = "";
  search.value = "";
  status.value = "ALL";
  page.value = 1;
};

// ── Create / edit modal ──────────────────────────────────────
const openEdit = (item: Equipment) => router.push(`/catalog/edit/${item.parentId ?? item.id}`);

// ── Delete ───────────────────────────────────────────────────
const deleteTarget = ref<Equipment | null>(null);
const deleting = ref(false);

const errorMessage = (err: unknown): string => {
  const d = (err as { data?: { message?: string | string[] } })?.data;
  const message = Array.isArray(d?.message) ? d.message[0] : d?.message;
  return message || t("common.error");
};

const onDelete = async () => {
  if (!deleteTarget.value) return;
  deleting.value = true;
  try {
    await api.deleteEquipment(deleteTarget.value.id);
    toast.add({ title: t("catalog.deleted"), color: "success", icon: "solar:check-circle-linear" });
    deleteTarget.value = null;
    await refresh();
  } catch (err) {
    toast.add({ title: errorMessage(err), color: "error", icon: "solar:danger-triangle-linear" });
  } finally {
    deleting.value = false;
  }
};

/** Secondary actions for the "more" menu (shared by desktop + mobile). */
const moreMenuItems = (item: Equipment): DropdownMenuItem[][] => {
  return [
    [
      {
        label: t("common.edit"),
        icon: "solar:pen-linear",
        onSelect: () => openEdit(item),
      },
      {
        label: t("common.delete"),
        icon: "solar:trash-bin-minimalistic-linear",
        color: "error",
        onSelect: () => {
          deleteTarget.value = item;
        },
      },
    ],
  ];
};
</script>
