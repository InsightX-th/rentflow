<template>
  <div class="space-y-6">
    <PageHeader :title="item?.name || t('common.loading')" :subtitle="item?.sku">
      <template #actions>
        <StatusBadge v-if="item" :status="item.status" kind="equipment" />
        <UButton
          v-if="canWrite && item"
          variant="outline"
          color="neutral"
          icon="solar:pen-linear"
          @click="editOpen = true"
        >
          {{ t("common.edit") }}
        </UButton>
        <UButton
          v-if="canWrite && item"
          variant="outline"
          color="error"
          icon="solar:trash-bin-minimalistic-linear"
          @click="deleteOpen = true"
        >
          {{ t("common.delete") }}
        </UButton>
      </template>
    </PageHeader>

    <UButton variant="link" color="neutral" icon="solar:alt-arrow-left-linear" size="sm" @click="router.push('/catalog')">
      {{ t("common.back") }}
    </UButton>

    <ErrorState v-if="error" :message="String(error)" @retry="refresh" />

    <div v-else-if="pending && !item" class="space-y-4">
      <USkeleton class="h-40 w-full rounded-2xl" />
      <USkeleton class="h-64 w-full rounded-2xl" />
    </div>

    <template v-else-if="item">
      <!-- ── Info ─────────────────────────────────────────── -->
      <section class="rounded-2xl border border-default bg-elevated p-5">
        <h2 class="mb-4 text-sm font-semibold text-default">{{ t("common.details") }}</h2>
        <dl class="grid gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <dt class="text-xs text-muted">{{ t("catalog.brand") }}</dt>
            <dd class="mt-0.5 text-sm font-medium text-default">{{ item.brand }}</dd>
          </div>
          <div>
            <dt class="text-xs text-muted">{{ t("catalog.model") }}</dt>
            <dd class="mt-0.5 text-sm font-medium text-default">{{ item.model }}</dd>
          </div>
          <div>
            <dt class="text-xs text-muted">{{ t("catalog.category") }}</dt>
            <dd class="mt-0.5 text-sm font-medium text-default">{{ item.category }}</dd>
          </div>
          <div>
            <dt class="text-xs text-muted">{{ t("catalog.dailyRate") }}</dt>
            <dd class="mt-0.5 text-sm font-medium text-default tabular-nums">{{ formatMoney(item.dailyRate) }}</dd>
          </div>
          <div v-if="item.weeklyRate != null">
            <dt class="text-xs text-muted">{{ t("catalog.weeklyRate") }}</dt>
            <dd class="mt-0.5 text-sm font-medium text-default tabular-nums">{{ formatMoney(item.weeklyRate) }}</dd>
          </div>
          <div v-if="item.monthlyRate != null">
            <dt class="text-xs text-muted">{{ t("catalog.monthlyRate") }}</dt>
            <dd class="mt-0.5 text-sm font-medium text-default tabular-nums">{{ formatMoney(item.monthlyRate) }}</dd>
          </div>
          <div>
            <dt class="text-xs text-muted">{{ t("catalog.availableQty") }}</dt>
            <dd class="mt-0.5 text-sm font-medium text-default tabular-nums">
              {{ item.availableQty }} / {{ item.totalQty }}
            </dd>
          </div>
          <div v-if="item.replacementValue != null">
            <dt class="text-xs text-muted">{{ t("catalog.replacementValue") }}</dt>
            <dd class="mt-0.5 text-sm font-medium text-default tabular-nums">{{ formatMoney(item.replacementValue) }}</dd>
          </div>
          <div v-if="item.supplier">
            <dt class="text-xs text-muted">{{ t("catalog.supplier") }}</dt>
            <dd class="mt-0.5 text-sm font-medium text-default">{{ item.supplier.name }}</dd>
          </div>
        </dl>
        <div v-if="item.description" class="mt-4 border-t border-default pt-4">
          <p class="text-xs text-muted">{{ t("catalog.description") }}</p>
          <p class="mt-1 whitespace-pre-line text-sm text-toned">{{ item.description }}</p>
        </div>
      </section>

      <!-- ── Units ────────────────────────────────────────── -->
      <section class="rounded-2xl border border-default bg-elevated p-5">
        <h2 class="mb-4 text-sm font-semibold text-default">
          {{ t("catalog.units") }}
          <span class="ml-1 text-muted">({{ item.units?.length ?? 0 }})</span>
        </h2>
        <EmptyState v-if="!item.units?.length" :title="t('common.empty')" :description="t('common.emptyHint')" />
        <div v-else class="overflow-x-auto">
          <table class="w-full text-sm">
            <thead>
              <tr class="border-b border-default text-left text-[11px] uppercase tracking-wider text-muted">
                <th class="px-3 py-2 font-medium">{{ t("catalog.serialNumber") }}</th>
                <th class="px-3 py-2 font-medium">{{ t("common.status") }}</th>
                <th class="px-3 py-2 font-medium">{{ t("catalog.warehouse") }}</th>
                <th class="px-3 py-2 font-medium">QR / RFID</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-default">
              <tr v-for="unit in item.units" :key="unit.id">
                <td class="px-3 py-2.5 font-mono text-xs text-toned">{{ unit.serialNumber }}</td>
                <td class="px-3 py-2.5">
                  <StatusBadge :status="unit.status" kind="equipment" />
                </td>
                <td class="px-3 py-2.5 text-toned">{{ unit.warehouse?.name ?? "—" }}</td>
                <td class="px-3 py-2.5 text-xs text-muted">
                  {{ unit.qrCode || "—" }} <span v-if="unit.rfidTag">/ {{ unit.rfidTag }}</span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <!-- ── Maintenance ──────────────────────────────────── -->
      <section class="rounded-2xl border border-default bg-elevated p-5">
        <h2 class="mb-4 text-sm font-semibold text-default">
          {{ t("catalog.maintenance") }}
          <span class="ml-1 text-muted">({{ item.maintenanceLogs?.length ?? 0 }})</span>
        </h2>
        <EmptyState v-if="!item.maintenanceLogs?.length" :title="t('common.empty')" :description="t('common.emptyHint')" />
        <div v-else class="space-y-2">
          <div
            v-for="log in item.maintenanceLogs"
            :key="log.id"
            class="rounded-xl border border-default px-4 py-3"
          >
            <div class="flex items-center justify-between gap-3">
              <span class="text-sm font-medium text-default">{{ log.type }}</span>
              <UBadge variant="subtle" size="sm" class="rounded-full">{{ log.status }}</UBadge>
            </div>
            <p class="mt-1 text-sm text-toned">{{ log.description }}</p>
            <p class="mt-1 text-xs text-muted">
              {{ formatDateTime(log.createdAt) }}
              <span v-if="log.cost != null"> · {{ formatMoney(log.cost) }}</span>
            </p>
          </div>
        </div>
      </section>
    </template>

    <!-- ── Edit modal ────────────────────────────────────── -->
    <EquipmentFormModal v-model:open="editOpen" :equipment="item" @saved="refresh" />

    <!-- ── Delete confirm ────────────────────────────────── -->
    <ConfirmDialog
      :open="deleteOpen"
      :title="t('catalog.deleteEquipment')"
      :message="item ? `${item.name} — ${t('common.deleteConfirm')}` : ''"
      :loading="deleting"
      @confirm="onDelete"
      @cancel="deleteOpen = false"
    />
  </div>
</template>

<script setup lang="ts">
import type { EquipmentDetail } from "~/types/api";

const { t } = useI18n();
const { can } = useCan();
const { formatMoney, formatDate, formatDateTime } = useFormat();
const api = useApi();
const toast = useToast();
const router = useRouter();
const route = useRoute();

const canWrite = computed(() => can("equipment", "write"));
const id = computed(() => String(route.params.id ?? ""));

const {
  data: item,
  pending,
  error,
  refresh,
} = await useFetch<EquipmentDetail>(() => `/api/proxy/equipment/${id.value}`);

watch(id, () => refresh());

// ── Edit ─────────────────────────────────────────────────────
const editOpen = ref(false);

// ── Delete ───────────────────────────────────────────────────
const deleteOpen = ref(false);
const deleting = ref(false);

const errorMessage = (err: unknown): string => {
  const d = (err as { data?: { message?: string | string[] } })?.data;
  const message = Array.isArray(d?.message) ? d.message[0] : d?.message;
  return message || t("common.error");
};

const onDelete = async () => {
  if (!item.value) return;
  deleting.value = true;
  try {
    await api.deleteEquipment(item.value.id);
    toast.add({ title: t("catalog.deleted"), color: "success", icon: "solar:check-circle-linear" });
    deleteOpen.value = false;
    await router.push("/catalog");
  } catch (err) {
    toast.add({ title: errorMessage(err), color: "error", icon: "solar:danger-triangle-linear" });
  } finally {
    deleting.value = false;
  }
};
</script>
