<template>
  <UDropdownMenu :items="items" :content="{ align: 'start' }" :ui="{ content: 'w-72' }" @update:open="(open) => { if (open) load(); }">
    <button type="button" class="hidden h-10 min-w-0 max-w-56 shrink-0 items-center gap-2 rounded-xl border border-default px-2.5 text-sm font-medium hover:border-accented hover:bg-muted lg:flex" aria-label="เมนูบริษัทและคลัง">
      <img v-if="brand?.logo" :src="brand.logo" alt="" class="size-6 shrink-0 rounded-md bg-white object-contain" width="24" height="24">
      <UIcon v-else name="solar:buildings-linear" class="size-4.5 shrink-0 text-primary" />
      <span class="truncate">{{ name }}</span>
      <UIcon name="solar:alt-arrow-down-linear" class="size-3.5 shrink-0 text-dimmed" />
    </button>
  </UDropdownMenu>
</template>

<script setup lang="ts">
import type { DropdownMenuItem } from "@nuxt/ui";
import type { Warehouse } from "~/types/api";

const { t } = useI18n();
const { can } = useCan();
const { user } = useAuth();
const { data: brand } = useNuxtData<{ name: string; logo: string | null }>("brand");
const name = computed(() => brand.value?.name || t("app.name"));
/** Asked for when the menu opens; most pages never need it. */
const warehouses = ref<Warehouse[]>();
const load = async () => {
  if (can("inventory")) warehouses.value = await $fetch<Warehouse[]>("/api/proxy/inventory/warehouses").catch(() => warehouses.value ?? []);
};

const items = computed<DropdownMenuItem[][]>(() => [
  [
    { type: "label", label: "บริษัท" },
    user.value?.role === "OWNER"
      ? { label: name.value, description: brand.value?.name ? "แก้ข้อมูลบริษัท" : "ยังไม่ได้ใส่ข้อมูลบริษัท กดเพื่อเพิ่ม", icon: "solar:buildings-linear", to: "/settings?tab=company" }
      : { type: "label", label: name.value, icon: "solar:buildings-linear" },
  ],
  ...(can("inventory") ? [[
    { type: "label" as const, label: "คลังสินค้า" },
    ...(warehouses.value?.filter((row) => row.isActive).map((row) => ({ label: row.name, description: `${row.code} · ${row._count?.units ?? 0} เครื่อง`, icon: "solar:garage-linear", to: `/inventory?warehouse=${row.id}` }))
      ?? [{ label: "กำลังโหลด…", disabled: true }]),
  ]] : []),
  [{ label: "เปิดหน้าให้ลูกค้าจองออนไลน์", icon: "solar:square-top-down-linear", to: "/book", target: "_blank" }],
]);
</script>
