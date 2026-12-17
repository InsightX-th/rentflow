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
          :to="`/catalog/edit/${rootId}`"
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

    <UButton variant="soft" color="neutral" icon="solar:alt-arrow-left-linear" size="sm" @click="router.push('/catalog')">
      {{ t("common.back") }}
    </UButton>

    <ErrorState v-if="error" :message="String(error)" @retry="refresh" />

    <div v-else-if="pending && !item" class="space-y-4">
      <USkeleton class="h-40 w-full rounded-2xl" />
      <USkeleton class="h-64 w-full rounded-2xl" />
    </div>

    <template v-else-if="item">
      <!-- ── Photos ───────────────────────────────────────── -->
      <section v-if="gallery.length" class="panel p-5">
        <h2 class="mb-4 text-sm font-semibold text-default">รูปสภาพสินค้า</h2>
        <div class="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
          <a v-for="(src, index) in gallery" :key="src" :href="src" target="_blank" rel="noopener" class="block overflow-hidden rounded-lg border border-default">
            <img :src="src" :alt="`รูปสภาพสินค้าที่ ${index + 1}`" class="aspect-square w-full object-cover" loading="lazy">
          </a>
        </div>
      </section>

      <!-- ── Info ─────────────────────────────────────────── -->
      <section class="panel p-5">
        <h2 class="mb-4 text-sm font-semibold text-default">{{ t("common.details") }}</h2>
        <dl class="grid gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
          <div v-if="item.slug || item.parent">
            <dt class="text-xs text-muted">Slug</dt>
            <dd class="mt-0.5 font-mono text-sm text-default">{{ item.slug ?? "ใช้ของสินค้าหลัก" }}</dd>
          </div>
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
          <div v-if="item.subcategory">
            <dt class="text-xs text-muted">หมวดหมู่ย่อย</dt>
            <dd class="mt-0.5 text-sm font-medium text-default">{{ item.subcategory }}</dd>
          </div>
          <div>
            <dt class="text-xs text-muted">ค่าเช่า</dt>
            <dd class="mt-0.5 text-sm font-medium"><PriceTag :daily-rate="item.dailyRate" :promo-rate="item.promoRate" :rate-type="item.rateType" /></dd>
          </div>
          <div>
            <dt class="text-xs text-muted">สภาพสินค้า</dt>
            <dd class="mt-0.5 text-sm font-medium text-default tabular-nums">{{ item.conditionPercent == null ? "ยังไม่ระบุ" : `${item.conditionPercent}%` }}</dd>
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
        <div v-if="item.spec?.length" class="mt-4 border-t border-default pt-4">
          <p class="mb-2 text-xs text-muted">คุณสมบัติสินค้า</p>
          <dl class="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
            <div v-for="row in item.spec" :key="row.name" class="flex justify-between gap-3 border-b border-default pb-1">
              <dt class="text-toned">{{ row.name }}</dt>
              <dd class="font-medium text-default">{{ row.value }}</dd>
            </div>
          </dl>
        </div>
        <div v-if="item.description" class="mt-4 border-t border-default pt-4">
          <p class="text-xs text-muted">{{ t("catalog.description") }}</p>
          <p class="mt-1 whitespace-pre-line text-sm text-toned">{{ item.description }}</p>
        </div>
      </section>

      <!-- ── Conditions ───────────────────────────────────── -->
      <section class="panel p-5">
        <h2 class="mb-4 flex items-center justify-between gap-2 text-sm font-semibold text-default">
          <span>สภาพสินค้าทั้งหมด</span>
          <UButton v-if="canWrite" variant="outline" color="neutral" icon="solar:add-circle-linear" :to="`/catalog/edit/${rootId}`">เพิ่มหรือแก้ไขสภาพ</UButton>
        </h2>
        <div class="overflow-x-auto">
          <table v-stack class="stack-table w-full text-sm">
            <thead>
              <tr class="border-b border-default bg-muted text-left text-xs text-muted">
                <th class="px-3 py-2 font-medium">สภาพ</th>
                <th class="px-3 py-2 font-medium">{{ t("catalog.sku") }}</th>
                <th class="px-3 py-2 text-right font-medium">ค่าเช่า</th>
                <th class="px-3 py-2 text-right font-medium">{{ t("catalog.availableQty") }}</th>
                <th class="px-3 py-2 font-medium">{{ t("common.status") }}</th>
                <th v-if="canWrite" class="px-3 py-2 text-right font-medium">{{ t("common.actions") }}</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-default">
              <tr v-for="row in conditions" :key="row.id" :class="row.id === item.id ? 'bg-muted/50' : ''">
                <td class="px-3 py-2.5">
                  <NuxtLink :to="`/catalog/${row.id}`" class="flex items-center gap-2 font-medium text-default hover:text-primary">
                    <img v-if="equipmentCover(row)" :src="equipmentCover(row)!" alt="" class="size-8 rounded object-cover" loading="lazy">
                    {{ row.conditionPercent == null ? "ไม่ระบุสภาพ" : `สภาพ ${row.conditionPercent}%` }}
                  </NuxtLink>
                </td>
                <td class="px-3 py-2.5 font-mono text-xs text-toned">{{ row.sku }}</td>
                <td class="px-3 py-2.5 text-right"><PriceTag :daily-rate="row.dailyRate" :promo-rate="row.promoRate" :rate-type="row.rateType" /></td>
                <td class="px-3 py-2.5 text-right tabular-nums text-toned">{{ row.availableQty }} / {{ row.totalQty }}</td>
                <td class="px-3 py-2.5"><StatusBadge :status="row.status" kind="equipment" /></td>
                <td v-if="canWrite" class="px-3 py-2.5 text-right">
                  <UButton size="sm" variant="outline" color="neutral" icon="solar:pen-linear" :to="`/catalog/edit/${rootId}`">แก้ไขสภาพ</UButton>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <!-- ── Units ────────────────────────────────────────── -->
      <section class="panel p-5">
        <h2 class="mb-4 text-sm font-semibold text-default">
          {{ t("catalog.units") }}
          <span class="ml-1 text-muted">({{ item.units?.length ?? 0 }})</span>
          <UButton v-if="item.units?.length" :to="{ path: '/scanner/labels', query: { equipment: item.id } }" variant="outline" color="neutral" icon="solar:printer-linear" class="float-right">พิมพ์ฉลาก</UButton>
        </h2>
        <EmptyState v-if="!item.units?.length" :title="t('common.empty')" :description="t('common.emptyHint')" />
        <div v-else class="overflow-x-auto">
          <table v-stack class="stack-table w-full text-sm">
            <thead>
              <tr class="border-b border-default bg-muted text-left text-xs text-muted">
                <th class="px-3 py-2 font-medium">{{ t("catalog.serialNumber") }}</th>
                <th class="px-3 py-2 font-medium">{{ t("common.status") }}</th>
                <th class="px-3 py-2 font-medium">{{ t("catalog.warehouse") }}</th>
                <th class="px-3 py-2 font-medium">สภาพ</th>
                <th class="px-3 py-2 font-medium">รหัส QR / บาร์โค้ด</th>
                <th class="px-3 py-2 font-medium">ฉลาก</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-default">
              <tr v-for="unit in item.units" :key="unit.id">
                <td class="px-3 py-2.5 font-mono text-xs text-toned sm:whitespace-nowrap">{{ unit.serialNumber }}</td>
                <td class="px-3 py-2.5">
                  <StatusBadge :status="unit.status" kind="equipment" />
                </td>
                <td class="px-3 py-2.5 text-toned">{{ unit.warehouse?.name ?? "—" }}</td>
                <td class="px-3 py-2.5 text-toned tabular-nums">{{ unit.conditionPercent == null ? "—" : `${unit.conditionPercent}%` }}</td>
                <td class="px-3 py-2.5 text-xs text-muted">
                  <span class="font-mono">{{ unitCode(unit) }}</span> <span v-if="unit.rfidTag">· RFID {{ unit.rfidTag }}</span>
                </td>
                <td class="px-3 py-1.5"><UButton variant="soft" icon="solar:qr-code-linear" @click="labelUnit = unit">ดูฉลาก</UButton></td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <!-- ── Maintenance ──────────────────────────────────── -->
      <section class="panel p-5">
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

    <UModal :open="Boolean(labelUnit)" title="ฉลาก QR / บาร์โค้ด" @update:open="(isOpen) => { if (!isOpen) labelUnit = undefined; }">
      <template #body>
        <div v-if="labelUnit && item" class="overflow-x-auto">
          <UnitLabel :unit="{ ...labelUnit, equipment: item }" class="mx-auto rounded-lg ring ring-default" />
        </div>
      </template>
      <template #footer>
        <UButton v-if="labelUnit" :to="{ path: '/scanner/labels', query: { unit: labelUnit.id } }" icon="solar:printer-linear">พิมพ์ฉลากนี้</UButton>
      </template>
    </UModal>

    <!-- ── Edit modal ────────────────────────────────────── -->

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
import type { EquipmentDetail, EquipmentUnit, EquipmentVariant } from "~/types/api";

const { t } = useI18n();
const { can } = useCan();
const { formatMoney, formatDateTime } = useFormat();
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

const labelUnit = ref<EquipmentUnit>();

const gallery = computed(() => {
  const current = item.value;
  if (!current) return [];
  const uploaded = current.images.map((image) => equipmentImageSrc(current.id, image));
  return uploaded.length ? uploaded : current.imageUrl ? [current.imageUrl] : [];
});

/** Every condition of the product: the parent first, then its variants, best condition first. */
const conditions = computed<EquipmentVariant[]>(() => {
  const current = item.value;
  if (!current) return [];
  const rows: EquipmentVariant[] = current.parent
    ? [current.parent, ...current.parent.variants]
    : [{ ...current, images: current.images.slice(0, 1) }, ...current.variants];
  return rows.sort((a, b) => (b.conditionPercent ?? -1) - (a.conditionPercent ?? -1));
});

/** Products are edited as a whole, from their top-level equipment. */
const rootId = computed(() => item.value?.parentId ?? item.value?.id ?? "");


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
