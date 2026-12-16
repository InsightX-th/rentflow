<template>
  <section class="space-y-4">
    <PageHeader title="รายการรับชำระ">
      <template #actions>
        <UButton to="/invoices" color="neutral" variant="soft">ใบแจ้งหนี้</UButton>
        <ExportCsvButton
          v-if="can('invoices')" endpoint="invoices/payments" filename="payments" :filters="filters"
          :fields="[{ key: 'paidAt', label: 'วันที่' }, { key: 'invoice.number', label: 'ใบแจ้งหนี้' }, { key: 'invoice.customer.name', label: 'ลูกค้า' }, { key: 'method', label: 'ช่องทาง' }, { key: 'amount', label: 'ยอดรับชำระ' }]"
        />
      </template>
    </PageHeader>
    <UAlert v-if="!can('invoices')" color="warning" title="บัญชีนี้ไม่มีสิทธิ์ดูรายการรับชำระ" />
    <template v-else>
      <div class="flex flex-wrap gap-2">
        <USelect v-model="method" :items="methods" aria-label="ช่องทางรับชำระ" @update:model-value="page = 1" />
        <DateRangeFilter v-model:from="from" v-model:to="to" label="วันที่รับชำระ" @change="page = 1" />
      </div>
      <ErrorState v-if="error" message="โหลดรายการรับชำระไม่สำเร็จ" @retry="refresh" />
      <p v-else-if="status === 'pending'" role="status">กำลังโหลด…</p>
      <p v-else-if="!data.items.length" class="text-muted">ไม่พบรายการรับชำระ</p>
      <ul v-else class="divide-y divide-default rounded-lg border border-default">
        <li v-for="payment in data.items" :key="payment.id" class="grid gap-x-3 gap-y-1 px-4 py-3 sm:grid-cols-[1fr_1.5fr_1.5fr_1fr_auto] sm:items-center">
          <NuxtLink :to="`/invoices/${payment.invoice.id}`" class="text-primary">{{ payment.invoice.number }}</NuxtLink>
          <span>{{ payment.invoice.customer.name }}</span>
          <span class="text-sm text-muted">{{ formatDate(payment.paidAt) }} · {{ methods.find(item => item.value === payment.method)?.label }}</span>
          <span class="font-medium">{{ formatMoney(payment.amount) }}</span>
          <UButton size="sm" variant="soft" icon="solar:eye-linear" class="justify-self-start" @click="view(`invoices/payments/${payment.id}/pdf`, `ใบเสร็จรับเงิน ${payment.invoice.number}`)">ดูใบเสร็จ</UButton>
        </li>
      </ul>
      <PaginationBar v-model:page="page" :page-size="data.pageSize" :total="data.total" />
    </template>
  </section>
</template>

<script setup lang="ts">
import type { Paginated } from "~/types/api";

interface Payment {
  id: string; paidAt: string; amount: string; method: string; reference: string | null;
  invoice: { id: string; number: string; customer: { name: string } };
}
useHead({ title: "รายการรับชำระ" });
const { can } = useCan();
const { view } = useDocument();
const { formatDate, formatMoney } = useFormat();
const request = useRequestFetch();
const page = ref(1);
const method = ref("ALL");
const methods = [
  { label: "ทุกช่องทาง", value: "ALL" }, { label: "โอนเงิน", value: "TRANSFER" }, { label: "เงินสด", value: "CASH" },
  { label: "บัตร", value: "CARD" }, { label: "QR", value: "QR" },
];
const from = ref("");
const to = ref("");
const filters = computed(() => ({
  method: method.value === "ALL" ? undefined : method.value, from: from.value || undefined, to: to.value || undefined,
}));
const { data, status, error, refresh } = await useAsyncData("all-payments", () =>
  can("invoices") ? request<Paginated<Payment>>("/api/proxy/invoices/payments", { query: { ...filters.value, page: page.value } })
    : Promise.resolve({ items: [], total: 0, page: 1, pageSize: 20 }),
  { default: () => ({ items: [], total: 0, page: 1, pageSize: 20 }), watch: [page, filters] });
</script>
