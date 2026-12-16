<template>
  <div class="space-y-5">
    <PageHeader :title="t('inventory.title')" :subtitle="t('inventory.subtitle')">
      <template #actions>
        <UButton v-if="canWrite" color="primary" icon="solar:add-linear" @click="openMove">
          {{ t("inventory.newMove") }}
        </UButton>
      </template>
    </PageHeader>

    <UAlert
      v-if="!canRead"
      :title="t('common.notFound')"
      :description="t('common.notFoundHint')"
      color="warning"
      variant="subtle"
      icon="solar:shield-warning-linear"
    />

    <template v-else>
      <!-- Tabs -->
      <div class="flex gap-1 rounded-xl border border-default bg-panel p-1">
        <button
          type="button"
          class="flex-1 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors"
          :class="tab === 'stock' ? 'bg-primary-soft text-primary' : 'text-toned hover:bg-muted'"
          @click="tab = 'stock'"
        >
          {{ t("inventory.stock") }}
        </button>
        <button
          type="button"
          class="flex-1 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors"
          :class="tab === 'moves' ? 'bg-primary-soft text-primary' : 'text-toned hover:bg-muted'"
          @click="tab = 'moves'"
        >
          {{ t("inventory.moves") }}
        </button>
      </div>

      <!-- ── Stock tab ───────────────────────────────────── -->
      <template v-if="tab === 'stock'">
        <div class="flex flex-wrap items-center gap-2">
          <USelect
            v-model="warehouseId"
            :items="warehouseOptions"
            :placeholder="t('inventory.selectWarehouse')"
            class="w-full sm:w-56"
          />
          <div v-if="stock" class="ml-auto rounded-xl border border-default bg-panel px-4 py-2 text-sm">
            <span class="text-muted">{{ t("inventory.totalUnits") }}: </span>
            <span class="font-semibold text-default tabular-nums">{{ stock.totalUnits }}</span>
          </div>
        </div>

        <ErrorState v-if="stockError" :message="String(stockError)" @retry="refreshStock" />

        <div v-else-if="stockPending && !stock" class="space-y-3">
          <USkeleton v-for="n in 5" :key="n" class="h-14 w-full rounded-xl" />
        </div>

        <EmptyState
          v-else-if="stock && stock.items.length === 0"
          :title="t('common.empty')"
          :description="t('common.emptyHint')"
        />

        <div v-else-if="stock" class="overflow-hidden panel">
          <div class="overflow-x-auto">
            <table v-stack class="stack-table w-full text-sm">
              <thead>
                <tr class="border-b border-default bg-muted text-left text-xs text-muted">
                  <th class="px-4 py-3 font-medium">{{ t("catalog.name") }}</th>
                  <th class="px-4 py-3 font-medium">{{ t("catalog.category") }}</th>
                  <th class="px-4 py-3 text-right font-medium">{{ t("common.total") }}</th>
                  <th class="px-4 py-3 text-right font-medium">{{ t("inventory.available") }}</th>
                  <th class="px-4 py-3 text-right font-medium">{{ t("inventory.out") }}</th>
                  <th class="px-4 py-3 text-right font-medium">{{ t("inventory.maintenance") }}</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-default">
                <tr v-for="row in stock.items" :key="row.equipment.id">
                  <td class="px-4 py-3">
                    <p class="font-medium text-default">{{ row.equipment.name }}</p>
                    <p class="font-mono text-xs text-muted">{{ row.equipment.sku }}</p>
                  </td>
                  <td class="px-4 py-3 text-toned">{{ row.equipment.category }}</td>
                  <td class="px-4 py-3 text-right font-semibold text-default tabular-nums">{{ row.total }}</td>
                  <td class="px-4 py-3 text-right text-success tabular-nums">{{ row.byStatus.AVAILABLE ?? 0 }}</td>
                  <td class="px-4 py-3 text-right text-info tabular-nums">{{ row.byStatus.OUT ?? 0 }}</td>
                  <td class="px-4 py-3 text-right text-warning tabular-nums">{{ row.byStatus.MAINTENANCE ?? 0 }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </template>

      <!-- ── Moves tab ───────────────────────────────────── -->
      <template v-else>
        <ErrorState v-if="movesError" :message="String(movesError)" @retry="refreshMoves" />

        <div v-else-if="movesPending && !moves" class="space-y-3">
          <USkeleton v-for="n in 5" :key="n" class="h-14 w-full rounded-xl" />
        </div>

        <EmptyState
          v-else-if="moves && moves.items.length === 0"
          :title="t('inventory.noMoves')"
          :description="t('common.emptyHint')"
        />

        <div v-else-if="moves" class="overflow-hidden panel">
          <div class="overflow-x-auto">
            <table v-stack class="stack-table w-full text-sm">
              <thead>
                <tr class="border-b border-default bg-muted text-left text-xs text-muted">
                  <th class="px-4 py-3 font-medium">{{ t("inventory.type") }}</th>
                  <th class="px-4 py-3 font-medium">{{ t("catalog.name") }}</th>
                  <th class="px-4 py-3 font-medium">{{ t("inventory.warehouses") }}</th>
                  <th class="px-4 py-3 text-right font-medium">{{ t("common.qty") }}</th>
                  <th class="px-4 py-3 font-medium">{{ t("inventory.reference") }}</th>
                  <th class="px-4 py-3 font-medium">{{ t("common.createdAt") }}</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-default">
                <tr v-for="move in moves.items" :key="move.id">
                  <td class="px-4 py-3">
                    <StatusBadge :status="move.type" kind="move" />
                  </td>
                  <td class="px-4 py-3 font-medium text-default">
                    {{ equipmentNames.get(move.equipmentId) ?? move.equipmentId }}
                  </td>
                  <td class="px-4 py-3 text-toned">{{ move.warehouse?.name ?? "—" }}</td>
                  <td class="px-4 py-3 text-right text-toned tabular-nums">{{ move.qty }}</td>
                  <td class="px-4 py-3 text-xs text-muted">{{ move.reference || "—" }}</td>
                  <td class="px-4 py-3 text-xs text-muted tabular-nums sm:whitespace-nowrap">{{ formatDateTime(move.createdAt) }}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <div class="px-4 pb-4">
            <PaginationBar v-model:page="movesPage" :page-size="50" :total="moves.total" />
          </div>
        </div>
      </template>
    </template>

    <!-- ── Create move modal ─────────────────────────────── -->
    <UModal v-model:open="moveOpen" :title="t('inventory.newMove')">
      <template #body>
        <UForm :state="moveForm" :schema="moveSchema" class="space-y-4" @submit="onSubmitMove">
          <UAlert v-if="moveError" :title="moveError" color="error" variant="subtle" icon="solar:danger-triangle-linear" />

          <UFormField :label="t('inventory.type')" name="type" required>
            <USelect v-model="moveForm.type" :items="moveTypeOptions" class="w-full" />
          </UFormField>

          <UFormField :label="t('catalog.name')" name="equipmentId" required>
            <USelect
              v-model="moveForm.equipmentId"
              :items="equipmentOptions"
              :placeholder="t('catalog.name')"
              class="w-full"
            />
          </UFormField>

          <UFormField
            v-if="moveForm.type === 'TRANSFER'"
            :label="t('catalog.units')"
            name="unitId"
            required
          >
            <USelect v-model="moveForm.unitId" :items="unitOptions" class="w-full" />
          </UFormField>

          <UFormField :label="t('inventory.warehouses')" name="warehouseId" required>
            <USelect
              v-model="moveForm.warehouseId"
              :items="(warehouses ?? []).map((w) => ({ label: w.name, value: w.id }))"
              class="w-full"
            />
          </UFormField>

          <UFormField v-if="moveForm.type !== 'TRANSFER'" :label="t('common.qty')" name="qty" required>
            <NumberInput v-model="moveForm.qty" min="0" class="w-full" />
          </UFormField>

          <UFormField :label="t('inventory.reference')" name="reference">
            <UInput v-model="moveForm.reference" class="w-full" />
          </UFormField>

          <UFormField :label="t('projects.notes')" name="notes">
            <UTextarea v-model="moveForm.notes" :rows="2" class="w-full" />
          </UFormField>

          <div class="flex justify-end gap-2">
            <UButton variant="outline" color="neutral" @click="moveOpen = false">
              {{ t("common.cancel") }}
            </UButton>
            <UButton type="submit" color="primary" :loading="savingMove">
              {{ t("common.save") }}
            </UButton>
          </div>
        </UForm>
      </template>
    </UModal>
  </div>
</template>

<script setup lang="ts">
import { z } from "zod";
import type {
  Equipment,
  EquipmentUnit,
  InventoryStock,
  Paginated,
  StockMove,
  Warehouse,
} from "~/types/api";

const { t } = useI18n();
const { can } = useCan();
const { formatDateTime } = useFormat();
const api = useApi();
const toast = useToast();

const canRead = computed(() => can("inventory", "read"));
const canWrite = computed(() => can("inventory", "write"));

const tab = ref<"stock" | "moves">("stock");

// ── Stock ────────────────────────────────────────────────────
const route = useRoute();
const warehouseId = ref(typeof route.query.warehouse === "string" ? route.query.warehouse : "ALL");
watch(() => route.query.warehouse, (value) => { warehouseId.value = typeof value === "string" ? value : "ALL"; });
const {
  data: stock,
  pending: stockPending,
  error: stockError,
  refresh: refreshStock,
} = await useFetch<InventoryStock>("/api/proxy/inventory/stock", {
  query: computed(() => ({ warehouseId: warehouseId.value === "ALL" ? undefined : warehouseId.value })),
  enabled: canRead,
});

const { data: warehouses } = await useFetch<Warehouse[]>("/api/proxy/inventory/warehouses", {
  enabled: canRead,
});
const warehouseOptions = computed(() => [
  { label: t("inventory.allWarehouses"), value: "ALL" },
  ...(warehouses.value ?? []).map((w) => ({ label: w.name, value: w.id })),
]);

// Equipment list powers the move form + maps equipmentId → name in moves.
const { data: equipmentData } = await useFetch<Paginated<Equipment>>(
  "/api/proxy/equipment",
  { query: { pageSize: 100 }, enabled: canRead },
);
const equipmentOptions = computed(() =>
  (equipmentData.value?.items ?? []).map((e) => ({ label: `${e.name} (${e.sku})`, value: e.id })),
);
const equipmentNames = computed(
  () =>
    new Map(
      (equipmentData.value?.items ?? []).map((e) => [e.id, e.name] as const),
    ),
);

// ── Moves ────────────────────────────────────────────────────
const movesPage = ref(1);
const {
  data: moves,
  pending: movesPending,
  error: movesError,
  refresh: refreshMoves,
} = await useFetch<Paginated<StockMove>>("/api/proxy/inventory/moves", {
  query: computed(() => ({ page: movesPage.value, pageSize: 50 })),
  enabled: canRead,
});

const moveTypeOptions = ["IN", "OUT", "TRANSFER", "ADJUST"].map((s) => ({
  label: t(`inventory.${s}`),
  value: s,
}));

// ── Create move modal ────────────────────────────────────────
const moveOpen = ref(false);
const moveForm = reactive({
  type: "IN",
  equipmentId: "",
  warehouseId: "",
  qty: "1",
  unitId: "",
  reference: "",
  notes: "",
});

// Units are only needed for TRANSFER (serialized unit moves).
const units = ref<EquipmentUnit[]>([]);
watch([() => moveForm.type, () => moveForm.equipmentId], async ([type, equipmentId]) => {
  if (type === "TRANSFER" && equipmentId) {
    try {
      const detail = await api.equipmentDetail(equipmentId);
      units.value = detail.units ?? [];
    } catch {
      units.value = [];
    }
  } else {
    units.value = [];
  }
});
const unitOptions = computed(() =>
  units.value.map((u) => ({ label: u.serialNumber, value: u.id })),
);

const moveSchema = z.object({
  equipmentId: z.string().min(1, t("validation.equipmentId")),
  warehouseId: z.string().min(1, t("validation.warehouseId")),
});

const savingMove = ref(false);
const moveError = ref("");

const errorMessage = (err: unknown): string => {
  const d = (err as { data?: { message?: string | string[] } })?.data;
  const message = Array.isArray(d?.message) ? d.message[0] : d?.message;
  return message || t("common.error");
};

const openMove = () => {
  Object.assign(moveForm, {
    type: "IN",
    equipmentId: "",
    warehouseId: warehouseId.value === "ALL" ? "" : warehouseId.value,
    qty: "1",
    unitId: "",
    reference: "",
    notes: "",
  });
  moveError.value = "";
  moveOpen.value = true;
};

const onSubmitMove = async () => {
  moveError.value = "";
  savingMove.value = true;
  try {
    const body: Record<string, unknown> = {
      type: moveForm.type,
      equipmentId: moveForm.equipmentId,
      warehouseId: moveForm.warehouseId,
      qty: moveForm.type === "TRANSFER" ? 1 : Number(moveForm.qty),
    };
    if (moveForm.type === "TRANSFER") {
      if (!moveForm.unitId) {
        moveError.value = t("validation.incomplete");
        savingMove.value = false;
        return;
      }
      body.unitId = moveForm.unitId;
    }
    if (moveForm.reference.trim()) body.reference = moveForm.reference.trim();
    if (moveForm.notes.trim()) body.notes = moveForm.notes.trim();

    await api.createStockMove(body);
    toast.add({ title: t("common.saved"), color: "success", icon: "solar:check-circle-linear" });
    moveOpen.value = false;
    await Promise.all([refreshStock(), refreshMoves()]);
  } catch (err) {
    moveError.value = errorMessage(err);
  } finally {
    savingMove.value = false;
  }
};

</script>
