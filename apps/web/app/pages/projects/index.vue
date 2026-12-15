<template>
  <div class="space-y-5">
    <PageHeader :title="t('projects.title')" :subtitle="t('projects.subtitle')">
      <template #actions>
        <ExportCsvButton endpoint="projects" filename="projects" :filters="query" :fields="[{ key: 'code', label: 'รหัสโปรเจกต์' }, { key: 'name', label: 'ชื่อโปรเจกต์' }, { key: 'customer.name', label: 'ลูกค้า' }, { key: 'manager.name', label: 'ผู้จัดการ' }, { key: 'startDate', label: 'เริ่ม' }, { key: 'endDate', label: 'สิ้นสุด' }, { key: 'status', label: 'สถานะ' }]" />
        <UButton
          v-if="canWrite"
          color="primary"
          icon="solar:add-linear"
          @click="router.push('/projects/new')"
        >
          {{ t("projects.new") }}
        </UButton>
      </template>
    </PageHeader>

    <!-- Toolbar -->
    <div class="flex flex-wrap items-center gap-2">
      <UInput
        v-model="searchInput"
        :placeholder="t('projects.searchPlaceholder')"
        icon="solar:magnifier-linear"
        class="w-full sm:w-72"
      />
      <USelect
        v-model="status"
        :items="statusOptions"
        :placeholder="t('common.status')"
        class="w-full sm:w-44"
        @update:model-value="onStatusChange"
      />
      <USelect v-model="managerId" :items="managerOptions" aria-label="ผู้จัดการ" @update:model-value="onStatusChange" />
      <USelect v-if="can('inventory')" v-model="warehouseId" :items="warehouseOptions" aria-label="คลังของอุปกรณ์ที่ลงทะเบียน" @update:model-value="onStatusChange" />
      <USelect v-model="view" :items="viewOptions" aria-label="มุมมองโปรเจกต์" />
      <UPopover v-if="view === 'list'">
        <UButton color="neutral" variant="soft">คอลัมน์</UButton>
        <template #content>
          <div class="space-y-2 p-3">
            <UCheckbox v-model="cols.customer" label="ลูกค้า" />
            <UCheckbox v-model="cols.manager" label="ผู้จัดการ" />
            <UCheckbox v-model="cols.date" label="วันเริ่ม" />
          </div>
        </template>
      </UPopover>
      <UButton
        variant="ghost"
        color="neutral"
        icon="solar:refresh-linear"
        :aria-label="t('common.retry')"
        @click="() => refresh()"
      />
    </div>

    <!-- Error -->
    <ErrorState v-if="error" :message="String(error)" @retry="refresh" />

    <!-- Loading -->
    <div v-else-if="pending && !data" class="space-y-3">
      <USkeleton v-for="n in 5" :key="n" class="h-14 w-full rounded-xl" />
    </div>

    <!-- Empty -->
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
      <UButton v-else-if="canWrite" color="primary" size="sm" @click="router.push('/projects/new')">
        {{ t("projects.new") }}
      </UButton>
    </EmptyState>

    <div v-else-if="data && view === 'board'" class="space-y-4">
      <div class="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <UCard v-for="state in projectStates" :key="state">
          <h2 class="mb-2 font-medium">{{ t(`projectStatus.${state}`) }}</h2>
          <ul class="space-y-2">
            <li v-for="project in data.items.filter(item => item.status === state)" :key="project.id">
              <NuxtLink :to="`/projects/${project.id}`" class="text-primary">{{ project.name }}</NuxtLink>
              <p class="text-sm text-muted">{{ formatDate(project.startDate) }}</p>
            </li>
          </ul>
        </UCard>
      </div>
      <PaginationBar v-model:page="page" :page-size="PAGE_SIZE" :total="data.total" />
    </div>
    <div v-else-if="data && view === 'calendar'" class="space-y-3">
      <UCard v-for="[day, projects] in calendar" :key="day">
        <h2 class="mb-2 font-medium">{{ day }}</h2>
        <ul class="space-y-2">
          <li v-for="project in projects" :key="project.id">
            <NuxtLink :to="`/projects/${project.id}`" class="text-primary">{{ project.name }}</NuxtLink>
            <span class="ml-2 text-sm text-muted">ถึง {{ formatDate(project.endDate) }}</span>
          </li>
        </ul>
      </UCard>
      <PaginationBar v-model:page="page" :page-size="PAGE_SIZE" :total="data.total" />
    </div>
    <!-- Table -->
    <div v-else-if="data" class="overflow-hidden rounded-2xl border border-default bg-elevated">
      <div class="overflow-x-auto">
        <table class="w-full text-sm">
          <thead>
            <tr
              class="border-b border-default text-left text-[11px] uppercase tracking-wider text-muted"
            >
              <th class="px-4 py-3 font-medium">{{ t("projects.code") }}</th>
              <th class="px-4 py-3 font-medium">{{ t("projects.name") }}</th>
              <th v-if="cols.customer" class="px-4 py-3 font-medium">{{ t("projects.customer") }}</th>
              <th v-if="cols.manager" class="px-4 py-3 font-medium">{{ t("projects.manager") }}</th>
              <th v-if="cols.date" class="px-4 py-3 font-medium">{{ t("projects.startDate") }}</th>
              <th class="px-4 py-3 font-medium">{{ t("common.status") }}</th>
              <th class="px-4 py-3 text-right font-medium">{{ t("common.actions") }}</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-default">
            <tr
              v-for="project in data.items"
              :key="project.id"
              class="cursor-pointer transition-colors hover:bg-muted/50"
              @click="openProject(project.id)"
            >
              <td class="px-4 py-3 font-mono text-xs text-toned">{{ project.code }}</td>
              <td class="px-4 py-3">
                <NuxtLink
                  :to="`/projects/${project.id}`"
                  class="font-medium text-default underline-offset-2 hover:text-primary hover:underline"
                  @click.stop
                >
                  {{ project.name }}
                </NuxtLink>
              </td>
              <td v-if="cols.customer" class="px-4 py-3 text-toned">{{ project.customer?.name ?? "—" }}</td>
              <td v-if="cols.manager" class="px-4 py-3 text-toned">{{ project.manager?.name ?? "—" }}</td>
              <td v-if="cols.date" class="px-4 py-3 text-toned tabular-nums">
                {{ formatDate(project.startDate) }}
              </td>
              <td class="px-4 py-3">
                <StatusBadge :status="project.status" kind="project" />
              </td>
              <td class="px-4 py-3 text-right">
                <UIcon name="solar:alt-arrow-right-linear" class="h-4 w-4 text-dimmed" />
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <div class="px-4 pb-4">
        <PaginationBar
          v-model:page="page"
          :page-size="PAGE_SIZE"
          :total="data.total"
        />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { Paginated, Project, Warehouse } from "~/types/api";

const { t } = useI18n();
const { can } = useCan();
const { formatDate } = useFormat();
const router = useRouter();

const PAGE_SIZE = 20;

const page = ref(1);
const searchInput = ref("");
const search = ref("");
const status = ref("ALL");
const managerId = ref("ALL");
const warehouseId = ref("ALL");
const view = ref("list");
const projectStates = ["DRAFT", "CONFIRMED", "IN_PROGRESS", "COMPLETED", "CANCELLED"];
const { data: managers } = await useFetch<{ id: string; name: string }[]>("/api/proxy/projects/managers");
const { data: warehouses } = await useAsyncData("project-list-warehouses", () =>
  can("inventory") ? useRequestFetch()<Warehouse[]>("/api/proxy/inventory/warehouses") : Promise.resolve([]),
  { default: () => [] });
const cols = reactive({ customer: true, manager: true, date: true });
const managerOptions = computed(() => [{ label: "ทุกผู้จัดการ", value: "ALL" },
  ...(managers.value ?? []).map(manager => ({ value: manager.id, label: manager.name }))]);
const warehouseOptions = computed(() => [{ label: "ทุกคลัง", value: "ALL" },
  ...warehouses.value.map(warehouse => ({ value: warehouse.id, label: warehouse.name }))]);
const viewOptions = [{ label: "รายการ", value: "list" }, { label: "บอร์ด", value: "board" }, { label: "ปฏิทิน", value: "calendar" }];

// Debounce the search box so we don't refetch on every keystroke.
let searchTimer: ReturnType<typeof setTimeout> | undefined;
watch(searchInput, (value) => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => {
    search.value = value.trim();
    page.value = 1;
  }, 300);
});

const onStatusChange = () => {
  page.value = 1;
};

const statusOptions = computed(() => [
  { label: t("projects.allStatuses"), value: "ALL" },
  ...projectStates.map((s) => ({
    label: t(`projectStatus.${s}`),
    value: s,
  })),
]);

const query = computed(() => ({
  page: page.value,
  pageSize: PAGE_SIZE,
  search: search.value || undefined,
  status: status.value === "ALL" ? undefined : status.value,
  managerId: managerId.value === "ALL" ? undefined : managerId.value,
  warehouseId: warehouseId.value === "ALL" ? undefined : warehouseId.value,
}));

const { data, pending, error, refresh } = await useFetch<Paginated<Project>>(
  "/api/proxy/projects",
  { query },
);

const hasActiveFilters = computed(
  () => search.value !== "" || status.value !== "ALL" || managerId.value !== "ALL" || warehouseId.value !== "ALL",
);

const clearFilters = () => {
  searchInput.value = "";
  search.value = "";
  status.value = "ALL";
  managerId.value = "ALL";
  warehouseId.value = "ALL";
  page.value = 1;
};

const calendar = computed(() => {
  const groups = new Map<string, Project[]>();
  for (const item of data.value?.items ?? []) {
    const day = formatDate(item.startDate);
    const entries = groups.get(day) ?? [];
    entries.push(item);
    groups.set(day, entries);
  }
  return [...groups.entries()];
});

const canWrite = computed(() => can("projects", "write"));

const openProject = (id: string) => {
  router.push(`/projects/${id}`);
};
</script>
