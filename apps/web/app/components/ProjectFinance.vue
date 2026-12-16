<template>
  <ErrorState v-if="error" message="โหลดข้อมูลการเงินไม่สำเร็จ" @retry="refresh()" />
  <div v-else-if="data" class="space-y-4">
    <div v-if="canWrite || can('rentals', 'write')" class="flex flex-wrap gap-2">
      <UButton v-if="can('rentals', 'write')" variant="soft" icon="solar:document-add-linear" :loading="busy === 'quote'" @click="act('quote', `rentals/quotations/from-project/${projectId}`, undefined, 'สร้างใบเสนอราคาฉบับร่างแล้ว')">สร้างใบเสนอราคา</UButton>
      <template v-if="canWrite">
        <UButton variant="soft" icon="solar:bill-list-linear" :disabled="!agreed" @click="dialog = 'deposit'">ออกใบแจ้งหนี้มัดจำ</UButton>
        <UButton variant="soft" icon="solar:bill-check-linear" :disabled="!agreed" :loading="busy === 'final'" @click="act('final', `invoices/project/${projectId}`, { kind: 'FINAL' }, 'ออกใบแจ้งหนี้งวดสุดท้ายแล้ว')">ออกใบแจ้งหนี้งวดสุดท้าย</UButton>
        <UButton variant="soft" color="neutral" icon="solar:wallet-linear" @click="openExpense">เพิ่มค่าใช้จ่าย</UButton>
      </template>
    </div>
    <p v-if="canWrite && !agreed" class="text-sm text-muted">ออกใบแจ้งหนี้จากหน้านี้ได้เมื่อมีใบเสนอราคาที่ลูกค้าอนุมัติแล้ว</p>

    <KpiTiles :cards="cards" />

    <div class="grid items-start gap-4 lg:grid-cols-2">
      <section class="panel p-5">
        <h2 class="mb-3 font-semibold text-highlighted">กำไรขาดทุน</h2>
        <dl class="space-y-2 text-sm">
          <div class="flex justify-between gap-3"><dt>รายได้ก่อน VAT<span class="block text-xs text-muted">{{ data.invoiced ? "จากใบแจ้งหนี้ที่ส่งแล้ว" : data.quoted ? "จากใบเสนอราคา" : "ประมาณจากราคาตั้ง" }}</span></dt><dd class="font-semibold tabular-nums">{{ formatMoney(data.beforeVat) }}</dd></div>
          <div v-for="cost in costs" :key="cost.label" class="flex justify-between gap-3 text-muted"><dt>{{ cost.label }}</dt><dd class="tabular-nums">−{{ formatMoney(cost.value) }}</dd></div>
          <div class="flex items-baseline justify-between gap-3 border-t border-default pt-2 font-semibold"><dt>กำไร ({{ data.margin }}%)</dt><dd class="text-lg tabular-nums" :class="data.profit < 0 ? 'text-error' : 'text-success'">{{ formatMoney(data.profit) }}</dd></div>
        </dl>
      </section>
      <section v-for="list in lists" :key="list.title" class="panel">
        <h2 class="border-b border-default px-5 py-3 font-semibold text-highlighted">{{ list.title }} <span class="font-normal text-muted">({{ list.rows.length }})</span></h2>
        <p v-if="!list.rows.length" class="p-5 text-sm text-muted">ยังไม่มี{{ list.title }}</p>
        <ul v-else class="divide-y divide-default">
          <li v-for="row in list.rows" :key="row.id" class="flex items-center gap-3 px-5 py-2.5 text-sm">
            <div class="min-w-0 flex-1"><component :is="row.to ? NuxtLink : 'span'" :to="row.to" class="font-medium" :class="row.to && 'text-primary hover:underline'">{{ row.title }}</component><p class="text-xs text-muted">{{ row.detail }}</p></div>
            <StatusBadge v-if="row.status" :status="row.status" :kind="list.kind" />
            <b class="tabular-nums">{{ formatMoney(row.amount) }}</b>
            <UButton v-if="list.removable && canWrite" variant="ghost" color="error" icon="solar:trash-bin-minimalistic-linear" :aria-label="`ลบ ${row.title}`" :loading="busy === row.id" @click="removeExpense(row.id)" />
          </li>
        </ul>
      </section>
    </div>

    <UModal :open="dialog === 'deposit'" title="ออกใบแจ้งหนี้มัดจำ" @update:open="(open) => { if (!open) dialog = ''; }">
      <template #body>
        <form class="space-y-4" @submit.prevent="deposit">
          <UFormField label="มัดจำกี่เปอร์เซ็นต์ของใบเสนอราคา" name="percent"><NumberInput v-model="percent" min="1" max="100" step="1" class="w-full" /></UFormField>
          <p class="text-sm text-muted">ยอดใบแจ้งหนี้ <b class="text-highlighted tabular-nums">{{ formatMoney(data.quoted * (Number(percent) || 0) / 100) }}</b> (รวม VAT) · บันทึกเป็นฉบับร่าง ตรวจแล้วค่อยส่ง</p>
          <div class="flex justify-end gap-2"><UButton variant="soft" color="neutral" @click="dialog = ''">ยกเลิก</UButton><UButton type="submit" :loading="busy === 'deposit'">สร้างใบแจ้งหนี้</UButton></div>
        </form>
      </template>
    </UModal>
    <UModal :open="dialog === 'expense'" title="เพิ่มค่าใช้จ่าย" @update:open="(open) => { if (!open) dialog = ''; }">
      <template #body>
        <form class="space-y-4" @submit.prevent="addExpense">
          <UFormField label="รายการ" name="description"><UInput v-model="expense.description" maxlength="200" class="w-full" /></UFormField>
          <div class="grid gap-4 sm:grid-cols-2">
            <UFormField label="ประเภท" name="category"><USelect v-model="expense.category" :items="categories" class="w-full" /></UFormField>
            <UFormField label="จำนวนเงิน (บาท)" name="amount"><NumberInput v-model="expense.amount" min="0" step="0.01" class="w-full" /></UFormField>
          </div>
          <UFormField label="วันที่จ่าย" name="spentAt"><DateField v-model="expense.spentAt" /></UFormField>
          <div class="flex justify-end gap-2"><UButton variant="soft" color="neutral" @click="dialog = ''">ยกเลิก</UButton><UButton type="submit" :loading="busy === 'expense'" :disabled="!expense.description.trim() || !(Number(expense.amount) > 0)">บันทึก</UButton></div>
        </form>
      </template>
    </UModal>
  </div>
</template>

<script setup lang="ts">
import { NuxtLink } from "#components";
import type { KpiCard } from "~/config/kpis";
import type { Money, ProjectFinanceSummary } from "~/types/api";

const props = defineProps<{ projectId: string }>();
const emit = defineEmits<{ changed: [] }>();
const { can } = useCan();
const { formatMoney, formatDate } = useFormat();
const { busy, run } = useAction();
const canWrite = computed(() => can("invoices", "write"));
const { data, error, refresh } = await useFetch<ProjectFinanceSummary>(`/api/proxy/invoices/project/${props.projectId}`);
const agreed = computed(() => data.value?.quotations.some((row) => row.status === "ACCEPTED") ?? false);

const cards = computed<KpiCard[]>(() => data.value ? [
  { label: "ประมาณการจากราคาตั้ง", value: formatMoney(data.value.estimate), icon: "solar:calculator-linear", tone: "secondary" },
  { label: "เสนอราคา", value: formatMoney(data.value.quoted), icon: "solar:document-text-linear", tone: "primary" },
  { label: "ออกใบแจ้งหนี้", value: formatMoney(data.value.invoiced), sub: `รับชำระแล้ว ${formatMoney(data.value.paid)}`, icon: "solar:bill-list-linear", tone: "success" },
  { label: "ค้างชำระ", value: formatMoney(data.value.outstanding), icon: "solar:clock-circle-linear", tone: "warning" },
] : []);
const costs = computed(() => data.value ? [
  { label: "ค่าแรงทีมงาน", value: data.value.costs.labour }, { label: "ค่าขนส่ง", value: data.value.costs.transport },
  { label: "ค่าเช่าช่วง", value: data.value.costs.subrental }, { label: "ค่าใช้จ่ายอื่น", value: data.value.costs.other },
] : []);

const categories = [{ label: "เดินทาง", value: "TRAVEL" }, { label: "อาหาร", value: "FOOD" }, { label: "สถานที่", value: "VENUE" }, { label: "วัสดุสิ้นเปลือง", value: "MATERIAL" }, { label: "อื่น ๆ", value: "OTHER" }];
const methods: Record<string, string> = { TRANSFER: "โอน", CASH: "เงินสด", CARD: "บัตร", QR: "QR" };
interface Line { id: string; title: string; detail: string; amount: Money; status?: string; to?: string }
interface List { title: string; kind?: "quotation" | "invoice"; removable?: boolean; rows: Line[] }
const lists = computed<List[]>(() => data.value ? [
  { title: "ใบเสนอราคา", kind: "quotation", rows: data.value.quotations.map((row) => ({ id: row.id, title: row.number, detail: row.title, amount: row.total, status: row.status, to: `/quotations?open=${row.id}` })) },
  { title: "ใบแจ้งหนี้", kind: "invoice", rows: data.value.invoices.map((row) => ({ id: row.id, title: row.number, detail: `ครบกำหนด ${formatDate(row.dueDate)}`, amount: row.total, status: row.status, to: `/invoices/${row.id}` })) },
  { title: "การรับชำระ", rows: data.value.payments.map((row) => ({ id: row.id, title: row.invoice.number, detail: `${formatDate(row.paidAt)} · ${methods[row.method] ?? row.method}${row.reference ? ` · ${row.reference}` : ""}`, amount: row.amount, to: `/invoices/${row.invoice.id}` })) },
  { title: "ค่าใช้จ่าย", removable: true, rows: data.value.expenses.map((row) => ({ id: row.id, title: row.description, detail: `${formatDate(row.spentAt)} · ${categories.find((item) => item.value === row.category)?.label ?? row.category}`, amount: row.amount })) },
] : []);

const dialog = ref<"" | "deposit" | "expense">("");
const percent = ref("50");
const expense = reactive({ description: "", category: "OTHER", amount: "", spentAt: "" });
const openExpense = () => {
  Object.assign(expense, { description: "", category: "OTHER", amount: "", spentAt: dayKey(new Date()) });
  dialog.value = "expense";
};
const act = async (name: string, path: string, body: Record<string, unknown> | undefined, done: string) => {
  if (!await run(name, () => $fetch(`/api/proxy/${path}`, { method: "POST", body }), done)) return;
  dialog.value = "";
  emit("changed");
  await refresh();
};
const deposit = () => act("deposit", `invoices/project/${props.projectId}`, { kind: "DEPOSIT", percent: Number(percent.value) }, "ออกใบแจ้งหนี้มัดจำแล้ว");
const addExpense = () => act("expense", "invoices/expenses", {
  projectId: props.projectId, category: expense.category, description: expense.description.trim(), amount: Number(expense.amount), spentAt: expense.spentAt || undefined,
}, "บันทึกค่าใช้จ่ายแล้ว");
const removeExpense = async (id: string) => {
  if (await run(id, () => $fetch(`/api/proxy/invoices/expenses/${id}`, { method: "DELETE" }), "ลบค่าใช้จ่ายแล้ว")) await refresh();
};
</script>
