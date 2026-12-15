<template>
  <div class="space-y-6">
    <PageHeader :title="t('loadout.title')" :subtitle="t('loadout.subtitle')">
      <template #actions>
        <UButton
          variant="ghost"
          color="neutral"
          icon="solar:refresh-linear"
          :aria-label="t('common.retry')"
          @click="refresh"
        />
      </template>
    </PageHeader>

    <ErrorState v-if="error" :message="String(error)" @retry="refresh" />

    <div v-else-if="pending" class="space-y-6">
      <div class="grid gap-3 sm:grid-cols-3">
        <USkeleton v-for="n in 3" :key="n" class="h-28 rounded-2xl" />
      </div>
      <USkeleton class="h-64 rounded-2xl" />
    </div>

    <template v-else>
      <!-- Stats -->
      <div class="grid gap-3 sm:grid-cols-3">
        <StatCard
          :label="t('loadout.pendingCount')"
          :value="String(pendingCount)"
          icon="solar:clock-circle-linear"
          color="text-warning"
        />
        <StatCard
          :label="t('loadout.pendingUnits')"
          :value="String(pendingUnits)"
          icon="solar:box-linear"
          color="text-primary"
        />
        <StatCard
          :label="t('loadout.outCount')"
          :value="String(outCount)"
          icon="solar:truck-linear"
          color="text-info"
        />
      </div>

      <UAlert
        v-if="canWrite && warehouseOptions.length === 0"
        :title="t('loadout.warehouseHint')"
        color="info"
        variant="subtle"
        icon="solar:info-circle-linear"
      />

      <!-- Pending checkout -->
      <section class="space-y-3">
        <div class="flex items-center gap-2">
          <h2 class="text-sm font-semibold text-default">{{ t("loadout.pending") }}</h2>
          <UBadge color="warning" variant="subtle" size="xs" class="tabular-nums">
            {{ pendingCount }}
          </UBadge>
          <span class="text-xs text-muted">{{ t("loadout.pendingHint") }}</span>
        </div>

        <EmptyState
          v-if="!pendingData || pendingData.items.length === 0"
          :title="t('loadout.noPending')"
          :description="t('loadout.noPendingHint')"
          icon="solar:check-circle-linear"
        />

        <div v-else class="hidden overflow-hidden rounded-2xl border border-default bg-elevated sm:block">
          <div class="overflow-x-auto">
            <table class="w-full text-sm">
              <thead>
                <tr class="border-b border-default text-left text-[11px] uppercase tracking-wider text-muted">
                  <th class="px-4 py-3 font-medium">{{ t("planning.equipment") }}</th>
                  <th class="px-4 py-3 font-medium">{{ t("planning.project") }}</th>
                  <th class="px-4 py-3 font-medium">{{ t("planning.period") }}</th>
                  <th class="px-4 py-3 text-right font-medium">{{ t("common.qty") }}</th>
                  <th class="px-4 py-3 font-medium">{{ t("loadout.unitsAssigned") }}</th>
                  <th class="px-4 py-3 text-right font-medium">{{ t("common.actions") }}</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-default">
                <tr
                  v-for="rental in pendingData.items"
                  :key="rental.id"
                  class="transition-colors hover:bg-muted/50"
                >
                  <td class="px-4 py-3">
                    <NuxtLink
                      :to="`/rentals/${rental.id}`"
                      class="font-medium text-default underline-offset-2 hover:text-primary hover:underline"
                    >
                      {{ rental.equipment?.name ?? "—" }}
                    </NuxtLink>
                    <p class="font-mono text-xs text-muted">{{ rental.equipment?.sku }}</p>
                  </td>
                  <td class="px-4 py-3">
                    <p class="text-toned">{{ rental.project?.name ?? "—" }}</p>
                    <p class="font-mono text-xs text-muted">{{ rental.project?.code }}</p>
                  </td>
                  <td class="px-4 py-3 tabular-nums text-toned">
                    {{ formatDate(rental.startDate) }} – {{ formatDate(rental.endDate) }}
                  </td>
                  <td class="px-4 py-3 text-right tabular-nums text-toned">{{ rental.qty }}</td>
                  <td class="px-4 py-3">
                    <p v-if="unitSerials(rental)" class="max-w-44 truncate font-mono text-xs text-toned">
                      {{ unitSerials(rental) }}
                    </p>
                    <p v-else class="text-xs text-muted">{{ t("loadout.noUnits") }}</p>
                  </td>
                  <td class="px-4 py-3 text-right">
                    <div class="flex justify-end gap-1">
                      <UButton
                        :to="`/rentals/${rental.id}`"
                        variant="ghost"
                        color="neutral"
                        size="sm"
                        icon="solar:eye-linear"
                        :aria-label="t('loadout.viewRental')"
                      />
                      <UButton
                        v-if="canWrite"
                        color="primary"
                        size="sm"
                        icon="solar:truck-linear"
                        @click="openCheckout(rental)"
                      >
                        {{ t("rentals.checkout") }}
                      </UButton>
                    </div>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <!-- Mobile pending cards -->
        <div v-if="pendingData && pendingData.items.length > 0" class="space-y-2 sm:hidden">
          <div
            v-for="rental in pendingData.items"
            :key="rental.id"
            class="rounded-2xl border border-default bg-elevated p-4"
          >
            <div class="flex items-start justify-between gap-3">
              <div class="min-w-0">
                <NuxtLink
                  :to="`/rentals/${rental.id}`"
                  class="block truncate font-medium text-default"
                >
                  {{ rental.equipment?.name ?? "—" }}
                </NuxtLink>
                <p class="mt-0.5 truncate font-mono text-xs text-muted">
                  {{ rental.equipment?.sku }}
                </p>
              </div>
              <UBadge color="warning" variant="subtle" size="sm" class="shrink-0 tabular-nums">
                ×{{ rental.qty }}
              </UBadge>
            </div>
            <div class="mt-3 flex items-center justify-between gap-2">
              <p class="min-w-0 truncate text-sm text-toned">
                {{ rental.project?.name ?? "—" }}
              </p>
              <p class="shrink-0 text-xs tabular-nums text-muted">
                {{ formatDate(rental.startDate) }}
              </p>
            </div>
            <UButton
              v-if="canWrite"
              color="primary"
              size="sm"
              icon="solar:truck-linear"
              class="mt-3 w-full"
              @click="openCheckout(rental)"
            >
              {{ t("rentals.checkout") }}
            </UButton>
          </div>
        </div>
      </section>

      <!-- Recently checked out -->
      <section class="space-y-3">
        <div class="flex items-center gap-2">
          <h2 class="text-sm font-semibold text-default">{{ t("loadout.done") }}</h2>
          <UBadge color="info" variant="subtle" size="xs" class="tabular-nums">
            {{ outCount }}
          </UBadge>
        </div>

        <EmptyState
          v-if="!doneData || doneData.items.length === 0"
          :title="t('loadout.noDone')"
          icon="solar:box-linear"
        />

        <div v-else class="overflow-hidden rounded-2xl border border-default bg-elevated">
          <ul class="divide-y divide-default">
            <li v-for="rental in doneData.items" :key="rental.id">
              <NuxtLink
                :to="`/rentals/${rental.id}`"
                class="flex flex-wrap items-center gap-3 px-4 py-3 transition-colors hover:bg-muted/40"
              >
                <div class="min-w-0 flex-1">
                  <p class="truncate text-sm font-medium text-default">
                    {{ rental.equipment?.name ?? "—" }}
                    <span class="font-mono text-xs text-muted">×{{ rental.qty }}</span>
                  </p>
                  <p class="truncate text-xs text-muted">
                    {{ rental.project?.name ?? "—" }} ·
                    {{ formatDate(rental.startDate) }} – {{ formatDate(rental.endDate) }}
                  </p>
                </div>
                <StatusBadge :status="rental.status" kind="rental" />
              </NuxtLink>
            </li>
          </ul>
        </div>
      </section>
    </template>

    <!-- ── Checkout modal ─────────────────────────────────────── -->
    <UModal v-model:open="checkoutOpen" :title="t('rentals.checkout')">
      <template #body>
        <UForm :state="checkoutForm" :schema="checkoutSchema" class="space-y-4" @submit="onSubmitCheckout">
          <UAlert
            v-if="checkoutError"
            :title="checkoutError"
            color="error"
            variant="subtle"
            icon="solar:danger-triangle-linear"
          />

          <div v-if="checkoutTarget" class="rounded-xl bg-muted/40 p-3 text-sm">
            <p class="font-medium text-default">
              {{ checkoutTarget.equipment?.name }}
              <span class="font-mono text-xs text-muted">×{{ checkoutTarget.qty }}</span>
            </p>
            <p class="mt-0.5 text-xs text-muted">
              {{ checkoutTarget.project?.name }} ·
              {{ formatDate(checkoutTarget.startDate) }} – {{ formatDate(checkoutTarget.endDate) }}
            </p>
          </div>

          <UFormField :label="t('inventory.selectWarehouse')" name="warehouseId" required>
            <USelect
              v-model="checkoutForm.warehouseId"
              :items="warehouseOptions"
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
  </div>
</template>

<script setup lang="ts">
import { z } from "zod";
import type { Paginated, Rental, Warehouse } from "~/types/api";

const { t } = useI18n();
const { can } = useCan();
const { formatDate } = useFormat();
const api = useApi();
const toast = useToast();

const canWrite = computed(() => can("rentals", "write"));
const canReadInventory = computed(() => can("inventory", "read"));

// ── Data: pending (RESERVED) + recently checked out (OUT) ──────
const {
  data: pendingData,
  pending: pendingLoading,
  error: pendingError,
  refresh: refreshPending,
} = await useFetch<Paginated<Rental>>("/api/proxy/rentals", {
  query: { status: "RESERVED", pageSize: 100 },
});

const {
  data: doneData,
  pending: doneLoading,
  error: doneError,
  refresh: refreshDone,
} = await useFetch<Paginated<Rental>>("/api/proxy/rentals", {
  query: { status: "OUT", pageSize: 20 },
});

const pending = computed(() => pendingLoading.value || doneLoading.value);
const error = computed(() => pendingError.value ?? doneError.value);

const refresh = () => {
  refreshPending();
  refreshDone();
};

const pendingCount = computed(() => pendingData.value?.total ?? 0);
const pendingUnits = computed(
  () => pendingData.value?.items.reduce((sum, r) => sum + r.qty, 0) ?? 0,
);
const outCount = computed(() => doneData.value?.total ?? 0);

// ── Warehouses (checkout needs one; only inventory readers can list) ──
const { data: warehouseData } = await useFetch<Warehouse[]>(
  "/api/proxy/inventory/warehouses",
  { enabled: canReadInventory },
);
const warehouseOptions = computed(() =>
  (warehouseData.value ?? [])
    .filter((w) => w.isActive)
    .map((w) => ({ label: `${w.name} (${w.code})`, value: w.id })),
);

const errorMessage = (err: unknown): string => {
  const d = (err as { data?: { message?: string | string[] } })?.data;
  const message = Array.isArray(d?.message) ? d.message[0] : d?.message;
  return message || t("common.error");
};

// ── Checkout modal ─────────────────────────────────────────────
const checkoutOpen = ref(false);
const checkoutTarget = ref<Rental | null>(null);
const checkoutForm = reactive({ warehouseId: "", notes: "" });
const checkoutSchema = z.object({
  warehouseId: z.string().min(1, t("common.required")),
});
const checkoutError = ref("");
const checkingOut = ref(false);

const openCheckout = (rental: Rental) => {
  checkoutTarget.value = rental;
  Object.assign(checkoutForm, { warehouseId: "", notes: "" });
  checkoutError.value = "";
  checkoutOpen.value = true;
};

const onSubmitCheckout = async () => {
  if (!checkoutTarget.value) return;
  checkoutError.value = "";
  checkingOut.value = true;
  try {
    const body: Record<string, unknown> = { warehouseId: checkoutForm.warehouseId };
    if (checkoutForm.notes.trim()) body.notes = checkoutForm.notes.trim();
    await api.checkoutRental(checkoutTarget.value.id, body);
    toast.add({
      title: t("rentals.checkoutSaved"),
      color: "success",
      icon: "solar:check-circle-linear",
    });
    checkoutOpen.value = false;
    refresh();
  } catch (err) {
    checkoutError.value = `${errorMessage(err)} — ${t("rentals.conflictHint")}`;
  } finally {
    checkingOut.value = false;
  }
};

const unitSerials = (rental: Rental): string => {
  const serials = rental.units
    .map((u) => u.unit?.serialNumber)
    .filter((s): s is string => Boolean(s));
  return serials.join(", ");
};
</script>
