<template>
  <div class="space-y-6">
    <PageHeader
      :title="rental?.equipment?.name || t('common.loading')"
      :subtitle="rental?.project?.name"
    >
      <template #actions>
        <StatusBadge v-if="rental" :status="rental.status" kind="rental" />
        <UButton
          v-if="canWrite && isReserved"
          color="primary"
          icon="solar:arrow-right-linear"
          @click="openCheckout"
        >
          {{ t("rentals.checkout") }}
        </UButton>
        <UButton
          v-if="canWrite && isOut"
          color="primary"
          icon="solar:arrow-left-linear"
          @click="openReturn"
        >
          {{ t("rentals.returnItem") }}
        </UButton>
        <UButton
          v-if="canWrite && isReserved"
          variant="outline"
          color="error"
          icon="solar:close-circle-linear"
          @click="cancelOpen = true"
        >
          {{ t("rentals.cancelBooking") }}
        </UButton>
      </template>
    </PageHeader>

    <UButton
      variant="link"
      color="neutral"
      icon="solar:alt-arrow-left-linear"
      size="sm"
      @click="router.push('/rentals')"
    >
      {{ t("common.back") }}
    </UButton>

    <ErrorState v-if="error" :message="String(error)" @retry="refresh" />

    <div v-else-if="pending && !rental" class="space-y-3">
      <USkeleton class="h-40 w-full rounded-2xl" />
      <USkeleton class="h-32 w-full rounded-2xl" />
    </div>

    <template v-else-if="rental">
      <!-- ── Summary ──────────────────────────────────────── -->
      <section class="rounded-2xl border border-default bg-elevated p-5">
        <h2 class="mb-4 text-sm font-semibold text-default">{{ t("rentals.detail") }}</h2>
        <dl class="grid gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <dt class="text-xs uppercase tracking-wider text-muted">{{ t("rentals.equipment") }}</dt>
            <dd class="mt-1 text-sm font-medium text-default">
              {{ rental.equipment?.name }}
              <span class="ml-1 font-mono text-xs text-muted">{{ rental.equipment?.sku }}</span>
            </dd>
          </div>
          <div>
            <dt class="text-xs uppercase tracking-wider text-muted">{{ t("rentals.project") }}</dt>
            <dd class="mt-1 text-sm font-medium text-default">
              {{ rental.project?.name }}
              <span class="ml-1 font-mono text-xs text-muted">{{ rental.project?.code }}</span>
            </dd>
          </div>
          <div>
            <dt class="text-xs uppercase tracking-wider text-muted">{{ t("common.qty") }}</dt>
            <dd class="mt-1 text-sm font-medium text-default tabular-nums">{{ rental.qty }}</dd>
          </div>
          <div>
            <dt class="text-xs uppercase tracking-wider text-muted">{{ t("rentals.startDate") }}</dt>
            <dd class="mt-1 text-sm font-medium text-default tabular-nums">{{ formatDate(rental.startDate) }}</dd>
          </div>
          <div>
            <dt class="text-xs uppercase tracking-wider text-muted">{{ t("rentals.endDate") }}</dt>
            <dd class="mt-1 text-sm font-medium text-default tabular-nums">{{ formatDate(rental.endDate) }}</dd>
          </div>
          <div>
            <dt class="text-xs uppercase tracking-wider text-muted">{{ t("common.createdAt") }}</dt>
            <dd class="mt-1 text-sm font-medium text-default">{{ formatDateTime(rental.createdAt) }}</dd>
          </div>
          <div v-if="rental.notes" class="sm:col-span-2 lg:col-span-3">
            <dt class="text-xs uppercase tracking-wider text-muted">{{ t("rentals.notes") }}</dt>
            <dd class="mt-1 text-sm text-toned">{{ rental.notes }}</dd>
          </div>
        </dl>
      </section>

      <!-- ── Assigned units ───────────────────────────────── -->
      <section class="rounded-2xl border border-default bg-elevated p-5">
        <h2 class="mb-4 text-sm font-semibold text-default">
          {{ t("rentals.units") }}
          <span class="ml-1 text-muted">({{ rental.units?.length ?? 0 }})</span>
        </h2>
        <EmptyState
          v-if="!rental.units?.length"
          :title="t('common.empty')"
          :description="t('common.emptyHint')"
        />
        <div v-else class="overflow-x-auto">
          <table class="w-full text-sm">
            <thead>
              <tr class="border-b border-default text-left text-[11px] uppercase tracking-wider text-muted">
                <th class="px-3 py-2 font-medium">#</th>
                <th class="px-3 py-2 font-medium">{{ t("rentals.serialNumber") }}</th>
                <th class="px-3 py-2 font-medium">{{ t("rentals.outAt") }}</th>
                <th class="px-3 py-2 font-medium">{{ t("rentals.returnedAt") }}</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-default">
              <tr v-for="(u, i) in rental.units" :key="u.id">
                <td class="px-3 py-2 text-muted tabular-nums">{{ i + 1 }}</td>
                <td class="px-3 py-2 font-mono text-default">{{ u.unit?.serialNumber ?? "—" }}</td>
                <td class="px-3 py-2 text-toned">{{ u.outAt ? formatDateTime(u.outAt) : "—" }}</td>
                <td class="px-3 py-2 text-toned">{{ u.returnedAt ? formatDateTime(u.returnedAt) : "—" }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </template>

    <!-- ── Checkout modal ────────────────────────────────── -->
    <UModal v-model:open="checkoutOpen" :title="t('rentals.checkout')">
      <template #body>
        <UForm :state="checkoutForm" :schema="checkoutSchema" class="space-y-4" @submit="onSubmitCheckout">
          <UAlert v-if="checkoutError" :title="checkoutError" color="error" variant="subtle" icon="solar:danger-triangle-linear" />

          <UFormField :label="t('rentals.warehouse')" name="warehouseId" required>
            <USelect
              v-model="checkoutForm.warehouseId"
              :items="warehouseOptions"
              :placeholder="t('rentals.selectWarehouse')"
              class="w-full"
            />
          </UFormField>

          <UFormField :label="t('rentals.checkoutNotes')" name="notes">
            <UTextarea v-model="checkoutForm.notes" :rows="2" class="w-full" />
          </UFormField>

          <div class="flex justify-end gap-2">
            <UButton variant="outline" color="neutral" @click="checkoutOpen = false">
              {{ t("common.cancel") }}
            </UButton>
            <UButton type="submit" color="primary" :loading="checkingOut">
              {{ t("rentals.checkout") }}
            </UButton>
          </div>
        </UForm>
      </template>
    </UModal>

    <!-- ── Return modal ──────────────────────────────────── -->
    <UModal v-model:open="returnOpen" :title="t('rentals.returnItem')">
      <template #body>
        <UForm :state="returnForm" :schema="returnSchema" class="space-y-4" @submit="onSubmitReturn">
          <UAlert v-if="returnError" :title="returnError" color="error" variant="subtle" icon="solar:danger-triangle-linear" />

          <UFormField :label="t('rentals.returnNotes')" name="notes">
            <UTextarea v-model="returnForm.notes" :rows="2" class="w-full" />
          </UFormField>

          <div class="flex justify-end gap-2">
            <UButton variant="outline" color="neutral" @click="returnOpen = false">
              {{ t("common.cancel") }}
            </UButton>
            <UButton type="submit" color="primary" :loading="returning">
              {{ t("rentals.returnItem") }}
            </UButton>
          </div>
        </UForm>
      </template>
    </UModal>

    <!-- ── Cancel confirm ────────────────────────────────── -->
    <UModal :open="cancelOpen" :title="t('rentals.cancelBooking')" @update:open="(v) => !v && (cancelOpen = false)">
      <template #body>
        <UAlert v-if="cancelError" :title="cancelError" color="error" variant="subtle" icon="solar:danger-triangle-linear" class="mb-3" />
        <p class="text-sm text-muted">{{ t("rentals.cancelConfirm") }}</p>
      </template>
      <template #footer>
        <div class="flex justify-end gap-2">
          <UButton variant="outline" color="neutral" :disabled="cancelling" @click="cancelOpen = false">
            {{ t("common.cancel") }}
          </UButton>
          <UButton color="error" :loading="cancelling" @click="onCancel">
            {{ t("rentals.cancelBooking") }}
          </UButton>
        </div>
      </template>
    </UModal>
  </div>
</template>

<script setup lang="ts">
import { z } from "zod";
import type { Rental, Warehouse } from "~/types/api";

const { t } = useI18n();
const { can } = useCan();
const { formatDate, formatDateTime } = useFormat();
const api = useApi();
const toast = useToast();
const router = useRouter();
const route = useRoute();

const canWrite = computed(() => can("rentals", "write"));
const canReadInventory = computed(() => can("inventory", "read"));
const id = computed(() => String(route.params.id ?? ""));

const {
  data: rental,
  pending,
  error,
  refresh,
} = await useFetch<Rental>(() => `/api/proxy/rentals/${id.value}`);

watch(id, () => refresh());

const isReserved = computed(() => rental.value?.status === "RESERVED");
const isOut = computed(() => rental.value?.status === "OUT");

const errorMessage = (err: unknown): string => {
  const d = (err as { data?: { message?: string | string[] } })?.data;
  const message = Array.isArray(d?.message) ? d.message[0] : d?.message;
  return message || t("common.error");
};

// ── Warehouses (for checkout) ─────────────────────────────────
// Checkout needs a warehouse; only roles that can read inventory can list
// them. The API stays the source of truth regardless.
const { data: warehouseData } = await useFetch<Warehouse[]>(
  "/api/proxy/inventory/warehouses",
  { enabled: canReadInventory },
);
const warehouseOptions = computed(() =>
  (warehouseData.value ?? [])
    .filter((w) => w.isActive)
    .map((w) => ({ label: `${w.name} (${w.code})`, value: w.id })),
);

// ── Checkout modal ────────────────────────────────────────────
const checkoutOpen = ref(false);
const checkoutForm = reactive({ warehouseId: "", notes: "" });
const checkoutSchema = z.object({
  warehouseId: z.string().min(1, t("common.required")),
});
const checkoutError = ref("");
const checkingOut = ref(false);

const openCheckout = () => {
  Object.assign(checkoutForm, { warehouseId: "", notes: "" });
  checkoutError.value = "";
  checkoutOpen.value = true;
};

const onSubmitCheckout = async () => {
  if (!rental.value) return;
  checkoutError.value = "";
  checkingOut.value = true;
  try {
    const body: Record<string, unknown> = { warehouseId: checkoutForm.warehouseId };
    if (checkoutForm.notes.trim()) body.notes = checkoutForm.notes.trim();
    await api.checkoutRental(rental.value.id, body);
    toast.add({
      title: t("rentals.checkoutSaved"),
      color: "success",
      icon: "solar:check-circle-linear",
    });
    checkoutOpen.value = false;
    await refresh();
  } catch (err) {
    checkoutError.value = `${errorMessage(err)} — ${t("rentals.conflictHint")}`;
  } finally {
    checkingOut.value = false;
  }
};

// ── Return modal ──────────────────────────────────────────────
const returnOpen = ref(false);
const returnForm = reactive({ notes: "" });
const returnSchema = z.object({
  notes: z.string().optional(),
});
const returnError = ref("");
const returning = ref(false);

const openReturn = () => {
  Object.assign(returnForm, { notes: "" });
  returnError.value = "";
  returnOpen.value = true;
};

const onSubmitReturn = async () => {
  if (!rental.value) return;
  returnError.value = "";
  returning.value = true;
  try {
    const body: Record<string, unknown> = {};
    if (returnForm.notes.trim()) body.notes = returnForm.notes.trim();
    await api.returnRental(rental.value.id, body);
    toast.add({
      title: t("rentals.returnSaved"),
      color: "success",
      icon: "solar:check-circle-linear",
    });
    returnOpen.value = false;
    await refresh();
  } catch (err) {
    returnError.value = `${errorMessage(err)} — ${t("rentals.conflictHint")}`;
  } finally {
    returning.value = false;
  }
};

// ── Cancel ────────────────────────────────────────────────────
const cancelOpen = ref(false);
const cancelling = ref(false);
const cancelError = ref("");

const onCancel = async () => {
  if (!rental.value) return;
  cancelError.value = "";
  cancelling.value = true;
  try {
    await api.cancelRental(rental.value.id);
    toast.add({
      title: t("rentals.cancelled"),
      color: "success",
      icon: "solar:check-circle-linear",
    });
    cancelOpen.value = false;
    await refresh();
  } catch (err) {
    cancelError.value = `${errorMessage(err)} — ${t("rentals.conflictHint")}`;
  } finally {
    cancelling.value = false;
  }
};
</script>
