<template>
  <div class="space-y-5">
    <PageHeader :title="t('customers.title')" :subtitle="t('customers.subtitle')">
      <template #actions>
        <ExportCsvButton endpoint="customers" filename="customers" :filters="query" :fields="[{ key: 'name', label: 'ลูกค้า' }, { key: 'type', label: 'ประเภท' }, { key: 'contact', label: 'ผู้ติดต่อ' }, { key: 'email', label: 'อีเมล' }, { key: 'phone', label: 'โทรศัพท์' }]" />
        <UButton v-if="canWrite" color="primary" icon="solar:add-linear" @click="openCreate">
          {{ t("customers.create") }}
        </UButton>
      </template>
    </PageHeader>

    <PageKpis page="customers" />

    <!-- Toolbar -->
    <div class="flex flex-wrap items-center gap-2">
      <UInput
        v-model="searchInput"
        :placeholder="t('customers.searchPlaceholder')"
        icon="solar:magnifier-linear"
        class="w-full sm:w-72"
      />
      <UButton
        variant="ghost"
        color="neutral"
        icon="solar:refresh-linear"
        :aria-label="t('common.retry')"
        @click="() => refresh()"
      />
    </div>

    <div class="flex flex-wrap gap-2">
      <USelect v-model="customerType" aria-label="ประเภทลูกค้า" :items="[{ label: 'ทุกประเภท', value: 'ALL' }, ...typeOptions]" />
      <UInput v-model.lazy="groupFilter" aria-label="กลุ่มลูกค้า" placeholder="กลุ่มลูกค้า" />
      <USelect v-if="can('invoices')" v-model="receives" aria-label="ยอดค้าง" :items="[{ label: 'ทุกสถานะยอดค้าง', value: 'ALL' }, { label: 'มียอดค้าง', value: 'yes' }, { label: 'ไม่มียอดค้าง', value: 'no' }]" />
    </div>

    <ErrorState v-if="error" :message="String(error)" @retry="refresh" />

    <div v-else-if="pending && !data" class="space-y-3">
      <USkeleton v-for="n in 5" :key="n" class="h-14 w-full rounded-xl" />
    </div>

    <EmptyState
      v-else-if="data && data.items.length === 0"
      :title="t('common.empty')"
      :description="t('common.emptyHint')"
    >
      <UButton v-if="canWrite" color="primary" size="sm" @click="openCreate">
        {{ t("customers.create") }}
      </UButton>
    </EmptyState>

    <div v-else-if="data" class="overflow-hidden panel">
      <div class="overflow-x-auto">
        <table v-stack class="stack-table w-full text-sm">
          <thead>
            <tr class="border-b border-default bg-muted text-left text-xs text-muted">
              <th class="px-4 py-3 font-medium">{{ t("customers.name") }}</th>
              <th class="px-4 py-3 font-medium">{{ t("customers.type") }}</th>
              <th class="px-4 py-3 font-medium">{{ t("customers.contact") }}</th>
              <th class="px-4 py-3 font-medium">{{ t("customers.phone") }}</th>
              <th class="px-4 py-3 font-medium">{{ t("customers.email") }}</th>
              <th v-if="canWrite" class="px-4 py-3 text-right font-medium">{{ t("common.actions") }}</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-default">
            <tr v-for="item in data.items" :key="item.id" class="transition-colors hover:bg-muted/50">
              <td class="px-4 py-3"><NuxtLink :to="`/customers/${item.id}`" class="font-medium text-primary hover:underline">{{ item.name }}</NuxtLink></td>
              <td class="px-4 py-3 text-toned">{{ t(`customers.${item.type}`) }}</td>
              <td class="px-4 py-3 text-toned">{{ item.contact || "—" }}</td>
              <td class="px-4 py-3 text-toned tabular-nums">{{ item.phone || "—" }}</td>
              <td class="px-4 py-3 text-toned">{{ item.email || "—" }}</td>
              <td v-if="canWrite" class="px-4 py-3 text-right">
                <div class="flex justify-end gap-1">
                  <UButton
                    variant="ghost"
                    color="neutral"
                    size="sm"
                    icon="solar:pen-linear"
                    :aria-label="t('common.edit')"
                    @click="openEdit(item)"
                  />
                  <UButton
                    variant="ghost"
                    color="error"
                    size="sm"
                    icon="solar:trash-bin-minimalistic-linear"
                    :aria-label="t('common.delete')"
                    @click="deleteTarget = item"
                  />
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <div class="px-4 pb-4">
        <PaginationBar v-model:page="page" :page-size="PAGE_SIZE" :total="data.total" />
      </div>
    </div>

    <CustomerFormModal v-model:open="modalOpen" :customer="editing" @saved="refresh()" />

    <!-- ── Delete confirm ────────────────────────────────── -->
    <ConfirmDialog
      :open="deleteTarget !== null"
      :title="t('customers.deleteCustomer')"
      :message="deleteTarget ? `${deleteTarget.name} — ${t('common.deleteConfirm')}` : ''"
      :loading="deleting"
      @confirm="onDelete"
      @cancel="deleteTarget = null"
    />
  </div>
</template>

<script setup lang="ts">
import type { Customer, Paginated } from "~/types/api";

const { t } = useI18n();
const { can } = useCan();
const api = useApi();
const toast = useToast();

const PAGE_SIZE = 20;
const canWrite = computed(() => can("customers", "write"));

const page = ref(1);
const customerType = ref("ALL");
const groupFilter = ref("");
const receives = ref("ALL");
watch([customerType, groupFilter, receives], () => { page.value = 1; });
const route = useRoute();
const searchInput = ref(typeof route.query.q === "string" ? route.query.q : "");
watch(() => route.query.q, value => { searchInput.value = typeof value === "string" ? value : ""; });
const search = ref(searchInput.value);

let searchTimer: ReturnType<typeof setTimeout> | undefined;
watch(searchInput, (value) => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => {
    search.value = value.trim();
    page.value = 1;
  }, 300);
});

const query = computed(() => ({
  page: page.value,
  pageSize: PAGE_SIZE,
  search: search.value || undefined,
  type: customerType.value === "ALL" ? undefined : customerType.value,
  group: groupFilter.value.trim() || undefined,
  receivables: receives.value === "ALL" ? undefined : receives.value,
}));

const { data, pending, error, refresh } = await useFetch<Paginated<Customer>>(
  "/api/proxy/customers",
  { query },
);

// ── Create / edit modal ──────────────────────────────────────
const modalOpen = ref(false);
const editing = ref<Customer>();
const openCreate = () => {
  editing.value = undefined;
  modalOpen.value = true;
};
const openEdit = (item: Customer) => {
  editing.value = item;
  modalOpen.value = true;
};
const typeOptions = [
  { label: t("customers.COMPANY"), value: "COMPANY" },
  { label: t("customers.PERSON"), value: "PERSON" },
];

const errorMessage = (err: unknown): string => {
  const d = (err as { data?: { message?: string | string[] } })?.data;
  const message = Array.isArray(d?.message) ? d.message[0] : d?.message;
  return message || t("common.error");
};

// ── Delete ───────────────────────────────────────────────────
const deleteTarget = ref<Customer | null>(null);
const deleting = ref(false);

const onDelete = async () => {
  if (!deleteTarget.value) return;
  deleting.value = true;
  try {
    await api.deleteCustomer(deleteTarget.value.id);
    toast.add({ title: t("customers.deleted"), color: "success", icon: "solar:check-circle-linear" });
    deleteTarget.value = null;
    await refresh();
  } catch (err) {
    toast.add({ title: errorMessage(err), color: "error", icon: "solar:danger-triangle-linear" });
  } finally {
    deleting.value = false;
  }
};
</script>
