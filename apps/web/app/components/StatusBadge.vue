<template>
  <UBadge :color="color" variant="subtle" size="sm" class="rounded-full font-medium">
    {{ label }}
  </UBadge>
</template>

<script setup lang="ts">
type Kind =
  | "project"
  | "equipment"
  | "invoice"
  | "move"
  | "rental"
  | "quotation"
  | "contract"
  | "task"
  | "maintenance"
  | "inspection"
  | "trip"
  | "subrental";
type BadgeColor = "neutral" | "info" | "primary" | "success" | "warning" | "error";

const props = defineProps<{
  status: string;
  kind?: Kind;
}>();

const { t } = useI18n();

const colorByKind: Record<Kind, Record<string, BadgeColor>> = {
  project: {
    INQUIRY: "neutral",
    DRAFT: "neutral",
    QUOTED: "warning",
    CONFIRMED: "info",
    PREPARING: "info",
    DISPATCHED: "primary",
    ON_SITE: "primary",
    RETURNED: "success",
    INVOICED: "success",
    COMPLETED: "success",
    CANCELLED: "error",
  },
  equipment: {
    AVAILABLE: "success",
    RESERVED: "warning",
    OUT: "info",
    MAINTENANCE: "warning",
    RETIRED: "neutral",
  },
  invoice: {
    DRAFT: "neutral",
    SENT: "info",
    PARTIAL: "warning",
    PAID: "success",
    OVERDUE: "error",
    CANCELLED: "neutral",
  },
  move: {
    IN: "success",
    OUT: "warning",
    TRANSFER: "info",
    ADJUST: "neutral",
  },
  rental: {
    RESERVED: "warning",
    OUT: "info",
    RETURNED: "success",
    CANCELLED: "neutral",
  },
  quotation: {
    DRAFT: "neutral",
    SENT: "info",
    ACCEPTED: "success",
    REJECTED: "error",
    EXPIRED: "neutral",
  },
  contract: {
    DRAFT: "neutral",
    ACTIVE: "primary",
    COMPLETED: "success",
    TERMINATED: "error",
  },
  task: {
    OPEN: "warning",
    IN_PROGRESS: "info",
    DONE: "success",
  },
  maintenance: {
    OPEN: "warning",
    IN_PROGRESS: "info",
    DONE: "success",
  },
  inspection: {
    PASS: "success",
    FAIL: "error",
    NOTE: "info",
  },
  trip: {
    SCHEDULED: "warning",
    IN_PROGRESS: "info",
    DONE: "success",
    CANCELLED: "neutral",
  },
  subrental: {
    ACTIVE: "primary",
    RETURNED: "success",
    CANCELLED: "neutral",
  },
};

const labelKeyByKind: Record<Kind, string> = {
  project: "projectStatus",
  equipment: "equipmentStatus",
  invoice: "invoiceStatus",
  move: "inventory",
  rental: "rentalStatus",
  quotation: "quotationStatus",
  contract: "contractStatus",
  task: "taskStatus",
  maintenance: "maintenanceStatus",
  inspection: "inspectionResult",
  trip: "tripStatus",
  subrental: "subrentalStatus",
};

const color = computed<BadgeColor>(() => {
  const kind = props.kind ?? "project";
  return colorByKind[kind][props.status] ?? "neutral";
});

const label = computed(() => {
  const kind = props.kind ?? "project";
  const base = labelKeyByKind[kind];
  // inventory move labels live directly under inventory.*
  const key = kind === "move" ? `inventory.${props.status}` : `${base}.${props.status}`;
  return t(key);
});
</script>
