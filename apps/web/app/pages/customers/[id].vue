<template>
  <div class="space-y-5">
    <UButton to="/customers" variant="soft" color="neutral" icon="solar:alt-arrow-left-linear" size="sm">{{ t("customers.title") }}</UButton>
    <ErrorState v-if="error" message="โหลดข้อมูลลูกค้าไม่สำเร็จ" @retry="refresh()" />
    <template v-else-if="data">
      <PageHeader :title="data.customer.name" :subtitle="[t(`customers.${data.customer.type}`), data.customer.group, data.customer.province].filter(Boolean).join(' · ')">
        <template #actions>
          <UButton v-if="can('customers', 'write')" variant="outline" color="neutral" icon="solar:pen-linear" @click="editing = true">แก้ไข</UButton>
          <UButton v-if="can('rentals', 'write')" :to="{ path: '/quotations', query: { create: '1', customerId: data.customer.id } }" variant="soft" icon="solar:document-add-linear">ใบเสนอราคา</UButton>
          <UButton v-if="can('projects', 'write')" :to="{ path: '/projects/new', query: { customerId: data.customer.id } }" icon="solar:add-circle-linear">โปรเจกต์ใหม่</UButton>
        </template>
      </PageHeader>
      <KpiTiles v-if="cards.length" :cards="cards" />
      <UTabs v-model="tab" :items="tabs" :content="false" variant="link" class="w-full" />

      <div v-if="tab === 'overview'" class="grid items-start gap-4 lg:grid-cols-2">
        <section class="panel p-5">
          <h2 class="mb-4 font-semibold text-highlighted">ข้อมูลติดต่อ</h2>
          <dl class="grid gap-x-6 gap-y-4 sm:grid-cols-2">
            <div v-for="item in contact" :key="item.label" :class="item.wide && 'sm:col-span-2'"><dt class="text-xs text-muted">{{ item.label }}</dt><dd class="mt-0.5 whitespace-pre-line text-sm font-medium"><a v-if="item.href" :href="item.href" class="text-primary hover:underline">{{ item.value }}</a><template v-else>{{ item.value || "—" }}</template></dd></div>
          </dl>
        </section>
        <section class="panel p-5">
          <h2 class="mb-4 font-semibold text-highlighted">ราคาและเครดิต</h2>
          <dl class="space-y-3 text-sm">
            <div class="flex justify-between gap-3"><dt class="text-muted">เครดิต</dt><dd class="font-medium">{{ data.customer.creditDays ? `${data.customer.creditDays} วัน` : "ชำระตามใบแจ้งหนี้ (7 วัน)" }}</dd></div>
            <div class="flex justify-between gap-3"><dt class="text-muted">ส่วนลดประจำ</dt><dd class="font-medium">{{ Number(data.customer.discountPercent) }}%</dd></div>
            <div class="flex justify-between gap-3"><dt class="text-muted">วงเงิน</dt><dd class="font-medium tabular-nums">{{ data.customer.creditLimit ? formatMoney(data.customer.creditLimit) : "ไม่ได้กำหนด" }}</dd></div>
          </dl>
          <div v-if="used !== null" class="mt-4">
            <div class="h-2.5 overflow-hidden rounded-full bg-elevated" role="meter" aria-label="ใช้วงเงินเครดิต" :aria-valuenow="used" aria-valuemin="0" aria-valuemax="100"><i class="block h-full rounded-full" :class="used > 100 ? 'bg-error' : used > 80 ? 'bg-warning' : 'bg-primary'" :style="{ width: `${Math.min(100, used)}%` }" /></div>
            <p class="mt-1.5 text-xs" :class="used > 100 ? 'font-semibold text-error' : 'text-muted'">ใช้ไป {{ used }}%{{ used > 100 ? " · เกินวงเงิน" : "" }}</p>
          </div>
        </section>
      </div>
      <section v-else class="panel">
        <p v-if="!lines.length" class="p-8 text-center text-sm text-muted">ยังไม่มีรายการ</p>
        <ul v-else class="divide-y divide-default">
          <li v-for="row in lines" :key="row.id">
            <NuxtLink :to="row.to" class="flex min-h-14 items-center gap-3 px-4 py-3 text-sm hover:bg-muted/60">
              <span class="min-w-0 flex-1"><span class="block truncate font-medium">{{ row.title }}</span><span class="block truncate text-xs text-muted">{{ row.detail }}</span></span>
              <StatusBadge :status="row.status" :kind="row.kind" />
              <b v-if="row.amount !== undefined" class="w-28 shrink-0 text-right tabular-nums">{{ formatMoney(row.amount) }}</b>
            </NuxtLink>
          </li>
        </ul>
      </section>
      <CustomerFormModal v-model:open="editing" :customer="data.customer" @saved="refresh()" />
    </template>
  </div>
</template>

<script setup lang="ts">
import type { KpiCard } from "~/config/kpis";
import type { Customer, Money } from "~/types/api";

interface Summary {
  customer: Customer;
  projects: { id: string; code: string; name: string; status: string; startDate: string; endDate: string }[] | null;
  quotations: { id: string; number: string; title: string; status: string; total: Money; createdAt: string }[] | null;
  invoices: { id: string; number: string; status: string; total: Money; paid: Money; dueDate: string }[] | null;
  finance: { invoiced: number; paid: number; outstanding: number; overdue: number; creditUsed: number | null } | null;
}

const { t } = useI18n();
const { can } = useCan();
const { formatMoney, formatDate } = useFormat();
const route = useRoute();
const editing = ref(false);
const { data, error, refresh } = await useFetch<Summary>(`/api/proxy/customers/${String(route.params.id)}/summary`);
useHead({ title: () => data.value?.customer.name ?? "ลูกค้า" });

const used = computed(() => data.value?.finance?.creditUsed ?? null);
const cards = computed<KpiCard[]>(() => {
  const finance = data.value?.finance;
  return finance ? [
    { label: "ออกใบแจ้งหนี้รวม", value: formatMoney(finance.invoiced), icon: "solar:bill-list-linear", tone: "primary" },
    { label: "รับชำระแล้ว", value: formatMoney(finance.paid), icon: "solar:check-circle-linear", tone: "success" },
    { label: "ค้างชำระ", value: formatMoney(finance.outstanding), sub: used.value === null ? undefined : `${used.value}% ของวงเงิน`, icon: "solar:clock-circle-linear", tone: "warning" },
    { label: "เกินกำหนด", value: formatMoney(finance.overdue), icon: "solar:danger-triangle-linear", tone: "error" },
  ] : [];
});
const contact = computed(() => {
  const customer = data.value?.customer;
  return customer ? [
    { label: "ผู้ติดต่อ", value: customer.contact }, { label: "เลขประจำตัวผู้เสียภาษี", value: customer.taxId },
    { label: "โทรศัพท์", value: customer.phone, href: customer.phone ? `tel:${customer.phone.replace(/[^\d+]/g, "")}` : undefined },
    { label: "อีเมล", value: customer.email, href: customer.email ? `mailto:${customer.email}` : undefined },
    { label: "ที่อยู่", value: [customer.address, customer.province].filter(Boolean).join(" "), wide: true }, { label: "หมายเหตุ", value: customer.notes, wide: true },
  ] : [];
});

const { tab, tabs } = useTabs([
  { label: "ภาพรวม", value: "overview" },
  ...(data.value?.projects ? [{ label: `โปรเจกต์ (${data.value.projects.length})`, value: "projects" }] : []),
  ...(data.value?.quotations ? [{ label: `ใบเสนอราคา (${data.value.quotations.length})`, value: "quotations" }] : []),
  ...(data.value?.invoices ? [{ label: `ใบแจ้งหนี้ (${data.value.invoices.length})`, value: "invoices" }] : []),
]);
interface Line { id: string; title: string; detail: string; status: string; kind: "project" | "quotation" | "invoice"; to: string; amount?: Money }
const lines = computed<Line[]>(() => {
  if (tab.value === "projects") return (data.value?.projects ?? []).map((row) => ({ id: row.id, title: row.name, detail: `${row.code} · ${formatDate(row.startDate)} – ${formatDate(row.endDate)}`, status: row.status, kind: "project", to: `/projects/${row.id}` }));
  if (tab.value === "quotations") return (data.value?.quotations ?? []).map((row) => ({ id: row.id, title: row.number, detail: `${row.title} · ${formatDate(row.createdAt)}`, status: row.status, kind: "quotation", to: `/quotations?open=${row.id}`, amount: row.total }));
  return (data.value?.invoices ?? []).map((row) => ({ id: row.id, title: row.number, detail: `ครบกำหนด ${formatDate(row.dueDate)} · ชำระแล้ว ${formatMoney(row.paid)}`, status: row.status, kind: "invoice", to: `/invoices/${row.id}`, amount: row.total }));
});
</script>
