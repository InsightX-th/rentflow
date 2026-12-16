<template>
  <div class="space-y-6">
    <PageHeader :title="invoice?.number || t('common.loading')" :subtitle="invoice?.customer?.name">
      <template #actions>
        <StatusBadge v-if="invoice" :status="invoice.status" kind="invoice" />
        <UButton v-if="invoice" variant="outline" color="neutral" icon="solar:eye-linear" @click="view(`invoices/${invoice.id}/pdf`, `ใบแจ้งหนี้ ${invoice.number}`)">ดูใบแจ้งหนี้</UButton>
        <UButton
          v-if="canWrite && invoice?.status === 'DRAFT'"
          color="primary"
          icon="solar:airplane-linear"
          :loading="sending"
          @click="sendInvoice"
        >
          {{ t("invoiceStatus.SENT") }}
        </UButton>
        <UButton
          v-if="canWrite && canAcceptPayment"
          color="primary"
          icon="solar:wallet-linear"
          @click="openPay"
        >
          {{ t("invoices.addPayment") }}
        </UButton>
      </template>
    </PageHeader>

    <UButton variant="soft" color="neutral" icon="solar:alt-arrow-left-linear" size="sm" @click="router.push('/invoices')">
      {{ t("common.back") }}
    </UButton>

    <ErrorState v-if="error" :message="String(error)" @retry="refresh" />

    <div v-else-if="pending && !invoice" class="space-y-4">
      <USkeleton class="h-40 w-full rounded-2xl" />
      <USkeleton class="h-64 w-full rounded-2xl" />
    </div>

    <template v-else-if="invoice">
      <!-- ── Summary ─────────────────────────────────────── -->
      <section class="panel p-5">
        <dl class="grid gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <dt class="text-xs text-muted">{{ t("invoices.customer") }}</dt>
            <dd class="mt-0.5 text-sm font-medium text-default">{{ invoice.customer?.name ?? "—" }}</dd>
          </div>
          <div>
            <dt class="text-xs text-muted">{{ t("invoices.project") }}</dt>
            <dd class="mt-0.5 text-sm font-medium text-default">
              <NuxtLink
                v-if="invoice.project"
                :to="`/projects/${invoice.project.id}`"
                class="text-primary hover:underline"
              >
                {{ invoice.project.code }} — {{ invoice.project.name }}
              </NuxtLink>
              <span v-else>—</span>
            </dd>
          </div>
          <div>
            <dt class="text-xs text-muted">{{ t("common.status") }}</dt>
            <dd class="mt-0.5"><StatusBadge :status="invoice.status" kind="invoice" /></dd>
          </div>
          <div>
            <dt class="text-xs text-muted">{{ t("invoices.issueDate") }}</dt>
            <dd class="mt-0.5 text-sm font-medium text-default tabular-nums">{{ formatDate(invoice.issueDate) }}</dd>
          </div>
          <div>
            <dt class="text-xs text-muted">{{ t("invoices.dueDate") }}</dt>
            <dd class="mt-0.5 text-sm font-medium text-default tabular-nums">{{ formatDate(invoice.dueDate) }}</dd>
          </div>
        </dl>

        <div class="mt-5 grid gap-3 border-t border-default pt-5 sm:grid-cols-4">
          <div class="rounded-xl bg-muted px-4 py-3">
            <p class="text-xs text-muted">{{ t("invoices.subtotal") }}</p>
            <p class="mt-1 text-sm font-semibold text-default tabular-nums">{{ formatMoney(invoice.subtotal) }}</p>
          </div>
          <div class="rounded-xl bg-muted px-4 py-3">
            <p class="text-xs text-muted">{{ t("invoices.vat") }}</p>
            <p class="mt-1 text-sm font-semibold text-default tabular-nums">{{ formatMoney(invoice.vat) }}</p>
          </div>
          <div class="rounded-xl bg-muted px-4 py-3">
            <p class="text-xs text-muted">{{ t("invoices.total") }}</p>
            <p class="mt-1 text-sm font-semibold text-default tabular-nums">{{ formatMoney(invoice.total) }}</p>
          </div>
          <div class="rounded-xl bg-primary-soft px-4 py-3">
            <p class="text-xs text-primary">{{ t("invoices.outstanding") }}</p>
            <p class="mt-1 text-sm font-bold text-primary tabular-nums">{{ formatMoney(outstanding) }}</p>
          </div>
        </div>

        <div v-if="invoice.notes" class="mt-4 border-t border-default pt-4">
          <p class="text-xs text-muted">{{ t("invoices.notes") }}</p>
          <p class="mt-1 whitespace-pre-line text-sm text-toned">{{ invoice.notes }}</p>
        </div>
      </section>

      <!-- ── Payments ────────────────────────────────────── -->
      <section class="panel p-5">
        <h2 class="mb-4 text-sm font-semibold text-default">
          {{ t("invoices.payments") }}
          <span class="ml-1 text-muted">({{ invoice.payments?.length ?? 0 }})</span>
        </h2>
        <EmptyState v-if="!invoice.payments?.length" :title="t('common.empty')" :description="t('common.emptyHint')" />
        <div v-else class="overflow-x-auto">
          <table v-stack class="stack-table w-full text-sm">
            <thead>
              <tr class="border-b border-default bg-muted text-left text-xs text-muted">
                <th class="px-3 py-2 font-medium">{{ t("invoices.amount") }}</th>
                <th class="px-3 py-2 font-medium">{{ t("invoices.method") }}</th>
                <th class="px-3 py-2 font-medium">{{ t("invoices.reference") }}</th>
                <th class="px-3 py-2 font-medium">{{ t("invoices.paidAt") }}</th>
                <th class="px-3 py-2 font-medium">ใบเสร็จ</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-default">
              <tr v-for="pay in invoice.payments" :key="pay.id">
                <td class="px-3 py-2.5 font-semibold text-default tabular-nums">{{ formatMoney(pay.amount) }}</td>
                <td class="px-3 py-2.5 text-toned">{{ t(`invoices.${pay.method}`) }}</td>
                <td class="px-3 py-2.5 text-xs text-muted">{{ pay.reference || "—" }}</td>
                <td class="px-3 py-2.5 text-xs text-muted tabular-nums sm:whitespace-nowrap">{{ formatDateTime(pay.paidAt) }}</td>
                <td class="px-3 py-1.5"><UButton size="sm" variant="soft" icon="solar:eye-linear" @click="view(`invoices/payments/${pay.id}/pdf`, `ใบเสร็จรับเงิน ${invoice.number}`)">ดูใบเสร็จ</UButton></td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </template>

    <!-- ── Payment modal ─────────────────────────────────── -->
    <UModal v-model:open="payOpen" :title="t('invoices.addPayment')">
      <template #body>
        <UForm :state="payForm" :schema="paySchema" class="space-y-4" @submit="onSubmitPay">
          <UAlert v-if="payError" :title="payError" color="error" variant="subtle" icon="solar:danger-triangle-linear" />

          <div class="grid gap-4 sm:grid-cols-2">
            <UFormField :label="t('invoices.amount')" name="amount" required :hint="`${t('invoices.remaining')}: ${formatMoney(outstanding)}`">
              <NumberInput v-model="payForm.amount" min="0.01" step="0.01" class="w-full" />
            </UFormField>
            <UFormField :label="t('invoices.method')" name="method">
              <USelect v-model="payForm.method" :items="methodOptions" class="w-full" />
            </UFormField>
          </div>

          <div class="grid gap-4 sm:grid-cols-2">
            <UFormField :label="t('invoices.reference')" name="reference">
              <UInput v-model="payForm.reference" class="w-full" />
            </UFormField>
            <UFormField :label="t('invoices.paidAt')" name="paidAt">
              <DateField v-model="payForm.paidAt" />
            </UFormField>
          </div>

          <UFormField :label="t('invoices.notes')" name="notes">
            <UTextarea v-model="payForm.notes" :rows="2" class="w-full" />
          </UFormField>

          <div class="flex justify-end gap-2">
            <UButton variant="outline" color="neutral" @click="payOpen = false">
              {{ t("common.cancel") }}
            </UButton>
            <UButton type="submit" color="primary" :loading="savingPay">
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
import { balanceSatang, paymentDefaults, paymentSatang } from "~/utils/payment";
import type { InvoiceDetail } from "~/types/api";

const { t } = useI18n();
const { can } = useCan();
const { user } = useAuth();
const { view } = useDocument();
const { formatMoney, formatDate, formatDateTime } = useFormat();
const api = useApi();
const toast = useToast();
const router = useRouter();
const route = useRoute();

const canWrite = computed(() => can("invoices", "write"));
const id = computed(() => String(route.params.id ?? ""));

const {
  data: invoice,
  pending,
  error,
  refresh,
} = await useFetch<InvoiceDetail>(() => `/api/proxy/invoices/${id.value}`);

watch(id, () => {
  payOpen.value = false;
  return refresh();
});

const balance = computed(() => invoice.value ? balanceSatang(invoice.value.total, invoice.value.paid) : 0);
const outstanding = computed(() => balance.value / 100);

const canAcceptPayment = computed(() =>
  invoice.value ? ["SENT", "PARTIAL", "OVERDUE"].includes(invoice.value.status) : false,
);

const errorMessage = (err: unknown): string => {
  const d = (err as { data?: { message?: string | string[] } })?.data;
  const message = Array.isArray(d?.message) ? d.message[0] : d?.message;
  return message || t("common.error");
};

// ── Send (DRAFT → SENT) ──────────────────────────────────────
const sending = ref(false);

const sendInvoice = async () => {
  if (!invoice.value) return;
  sending.value = true;
  try {
    await api.updateInvoice(invoice.value.id, { status: "SENT" });
    toast.add({ title: t("invoices.saved"), color: "success", icon: "solar:check-circle-linear" });
    await refresh();
  } catch (err) {
    toast.add({ title: errorMessage(err), color: "error", icon: "solar:danger-triangle-linear" });
  } finally {
    sending.value = false;
  }
};

// ── Payment modal ────────────────────────────────────────────
const payOpen = ref(false);
const payForm = reactive({
  amount: "",
  method: "TRANSFER",
  reference: "",
  paidAt: "",
  notes: "",
});

const methodOptions = ["TRANSFER", "CASH", "CARD", "QR"].map((m) => ({
  label: t(`invoices.${m}`),
  value: m,
}));

const paySchema = z.object({
  amount: z.string().min(1, t("validation.amount")),
});

const savingPay = ref(false);
const payError = ref("");
const storageKey = computed(() => `rentflow:payment:${user.value?.id}:${id.value}`);
const openPay = async () => {
  if (savingPay.value || !invoice.value) return;
  const key = storageKey.value;
  const unresolved = sessionStorage.getItem(key);
  if (unresolved) {
    savingPay.value = true;
    try {
      await refresh();
      if (storageKey.value !== key || error.value || !invoice.value) return;
      if (invoice.value.payments.some((payment) => payment.requestId === unresolved)) {
        sessionStorage.removeItem(key);
        toast.add({ title: t("invoices.paymentSaved"), color: "success" });
        return;
      }
    } finally {
      savingPay.value = false;
    }
  }
  Object.assign(payForm, {
    ...paymentDefaults(balance.value, new Date()),
    method: "TRANSFER",
    reference: "",
    notes: "",
  });
  payError.value = "";
  payOpen.value = true;
};

const onSubmitPay = async () => {
  if (!invoice.value || invoice.value.id !== id.value || savingPay.value) return;
  payError.value = "";
  const satang = paymentSatang(payForm.amount);
  if (satang <= 0) {
    payError.value = t("validation.incomplete");
    return;
  }
  if (satang > balance.value) {
    payError.value = t("invoices.overpay");
    return;
  }
  savingPay.value = true;
  try {
    // Retain only the operation ID until the server confirms this installment.
    const key = storageKey.value;
    const requestId = sessionStorage.getItem(key) ?? crypto.randomUUID();
    sessionStorage.setItem(key, requestId);
    const body: Record<string, unknown> = { amount: (satang / 100).toFixed(2), requestId };
    if (payForm.method) body.method = payForm.method;
    if (payForm.reference.trim()) body.reference = payForm.reference.trim();
    if (payForm.paidAt) body.paidAt = payForm.paidAt;
    if (payForm.notes.trim()) body.notes = payForm.notes.trim();

    await api.addPayment(invoice.value.id, body);
    sessionStorage.removeItem(key);
    toast.add({ title: t("invoices.paymentSaved"), color: "success", icon: "solar:check-circle-linear" });
    payOpen.value = false;
    await refresh();
  } catch (err) {
    payError.value = errorMessage(err);
  } finally {
    savingPay.value = false;
  }
};
</script>
