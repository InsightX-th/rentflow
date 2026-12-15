<template>
  <div class="space-y-5">
    <PageHeader :title="`สวัสดี, ${firstName}`" :subtitle="`${today} · ภาพรวมการดำเนินงานแบบเรียลไทม์`">
      <template #actions>
        <UButton v-if="can('rentals')" to="/timeline" variant="outline" color="neutral" icon="solar:sort-by-time-linear">ไทม์ไลน์</UButton>
        <UButton v-if="can('projects', 'write')" to="/projects/new" icon="solar:add-circle-linear">โปรเจกต์ใหม่</UButton>
      </template>
    </PageHeader>

    <ErrorState v-if="error" :message="'โหลดแดชบอร์ดไม่สำเร็จ'" @retry="refresh()" />
    <template v-else-if="data">
      <section class="hero grid grid-cols-1 gap-4 rounded-2xl p-4 sm:p-5 lg:grid-cols-[1.3fr_1fr]" aria-label="สิ่งที่ต้องจัดการวันนี้">
        <div class="min-w-0">
          <p class="text-sm text-white/80">วันนี้ต้องจัดการ</p>
          <p class="mb-3"><span class="text-4xl font-bold tabular-nums">{{ todo.length }}</span> เรื่อง</p>
          <p v-if="!todo.length" class="rounded-xl border border-white/15 bg-white/10 p-4 text-sm">ไม่มีเรื่องค้าง อุปกรณ์พอ ไม่มีของเลยกำหนดคืน และตารางงานไม่ชนกัน</p>
          <ul v-else class="space-y-2">
            <li v-for="entry in todo" :key="entry.title">
              <NuxtLink :to="entry.to" class="flex min-h-14 items-center gap-3 rounded-xl border border-white/15 bg-white/10 px-3 py-2.5 hover:bg-white/15">
                <span class="grid size-9 shrink-0 place-items-center rounded-lg" :class="entry.tone"><UIcon :name="entry.icon" class="size-5" /></span>
                <span class="min-w-0 flex-1">
                  <span class="block font-semibold">{{ entry.title }}</span>
                  <span class="block truncate text-xs text-white/75">{{ entry.detail }}</span>
                </span>
                <UIcon name="solar:arrow-right-linear" class="size-4.5 shrink-0" />
              </NuxtLink>
            </li>
          </ul>
        </div>

        <div class="flex flex-col rounded-xl border border-default bg-elevated p-4 text-default">
          <div class="flex items-center justify-between gap-2 text-sm text-muted">งานถัดไป <StatusBadge v-if="next" :status="next.status" kind="project" /></div>
          <template v-if="next">
            <NuxtLink :to="`/projects/${next.id}`" class="mt-1 text-lg font-bold leading-snug text-highlighted hover:underline">{{ next.name }}</NuxtLink>
            <p class="text-sm text-muted">{{ next.customer.name }}</p>
            <p class="mt-3 flex items-start gap-2 rounded-lg bg-muted px-3 py-2 text-sm"><UIcon name="solar:map-point-linear" class="mt-0.5 size-4 shrink-0" />{{ next.venue || next.province || "ยังไม่ระบุสถานที่" }}</p>
            <p class="mt-1.5 flex items-start gap-2 rounded-lg bg-muted px-3 py-2 text-sm"><UIcon name="solar:calendar-linear" class="mt-0.5 size-4 shrink-0" />{{ formatDateTime(next.startDate) }} – {{ formatDateTime(next.endDate) }}</p>
            <dl class="mt-auto grid grid-cols-2 gap-3 border-t border-default pt-3 text-sm">
              <div><dt class="text-xs text-muted">อีก</dt><dd class="font-semibold text-primary">{{ daysUntil(next.startDate) }}</dd></div>
              <div v-if="next.quantity !== null"><dt class="text-xs text-muted">อุปกรณ์</dt><dd class="font-semibold">{{ next.quantity }} ชิ้น</dd></div>
            </dl>
          </template>
          <p v-else class="my-auto py-6 text-center text-sm text-muted">ไม่มีงานที่จะเริ่มใน 14 วัน</p>
        </div>
      </section>

      <KpiTiles :cards="cards" />

      <section v-if="can('projects')">
        <div class="mb-2 flex items-center justify-between">
          <h2 class="font-semibold text-highlighted">ปฏิทินการจอง 14 วัน</h2>
          <UButton to="/projects?view=calendar" variant="link" trailing-icon="solar:arrow-right-linear">ดูทั้งเดือน</UButton>
        </div>
        <BookingCalendar :bookings="overview.calendar" />
      </section>

      <div class="grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div class="space-y-5">
          <RevenueChart v-if="can('reports')" />
        </div>

        <div class="space-y-5">
          <section v-if="can('transport')">
            <div class="mb-2 flex items-center justify-between"><h2 class="font-semibold text-highlighted">รับ–ส่งอุปกรณ์ 7 วัน</h2>
              <UButton to="/transport" variant="link" trailing-icon="solar:arrow-right-linear">ทั้งหมด</UButton></div>
            <ul class="panel divide-y divide-default">
              <li v-if="!overview.trips.length" class="p-6 text-center text-sm text-muted">ไม่มีรอบรถใน 7 วันนี้</li>
              <li v-for="trip in overview.trips" :key="trip.id" class="flex gap-3 p-3">
                <time class="w-14 shrink-0 text-center text-xs text-muted" :datetime="trip.scheduledAt">{{ shortDate.format(new Date(trip.scheduledAt)) }}<b class="block text-sm text-highlighted">{{ clock.format(new Date(trip.scheduledAt)) }}</b></time>
                <div class="min-w-0 flex-1 text-sm">
                  <p class="truncate font-medium"><UBadge :color="trip.type === 'DELIVERY' ? 'primary' : 'neutral'" variant="subtle" size="sm" class="mr-1 rounded-full">{{ trip.type === "DELIVERY" ? "ส่งของ" : "รับคืน" }}</UBadge>{{ trip.project ?? trip.to }}</p>
                  <p class="truncate text-xs text-muted">{{ trip.vehicle.plate }} · {{ trip.from }} → {{ trip.to }}</p>
                </div>
              </li>
            </ul>
          </section>

          <section v-if="can('equipment')">
            <div class="mb-2 flex items-center justify-between"><h2 class="font-semibold text-highlighted">อุปกรณ์ไม่พอ</h2></div>
            <ul class="panel divide-y divide-default">
              <li v-if="!operations.shortages.length" class="p-6 text-center text-sm text-muted">อุปกรณ์พอสำหรับทุกงานใน 14 วัน</li>
              <li v-for="item in operations.shortages" :key="item.id">
                <NuxtLink :to="`/catalog/${item.id}`" class="flex min-h-12 items-center justify-between gap-3 px-3 py-2.5 text-sm hover:bg-muted/60">
                  <span class="truncate">{{ item.name }}</span><b class="text-error tabular-nums">−{{ item.quantity }}</b>
                </NuxtLink>
              </li>
            </ul>
          </section>
        </div>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import type { KpiCard } from "~/config/kpis";
import type { DashboardStats, ProjectStatus } from "~/types/api";

interface CalendarProject {
  id: string; code: string; name: string; venue: string | null; province: string | null; startDate: string; endDate: string;
  status: ProjectStatus; quantity: number | null; customer: { name: string };
}
interface Trip { id: string; type: "DELIVERY" | "RETURN"; scheduledAt: string; from: string; to: string; project: string | null; vehicle: { plate: string } }
interface Overview { next: CalendarProject | null; calendar: CalendarProject[]; trips: Trip[]; crewConflicts: number }
interface Operations { shortageCount: number; shortages: { id: string; name: string; quantity: number }[]; overdueCount: number; overdue: { equipment: { name: string } }[] }

useHead({ title: "แดชบอร์ด" });
const { user } = useAuth();
const { can } = useCan();
const { formatMoney, formatNumber, formatDateTime } = useFormat();
const request = useRequestFetch();

const { data, error, refresh } = await useAsyncData("dashboard", async () => {
  const [stats, overview, operations] = await Promise.all([
    request<DashboardStats>("/api/proxy/dashboard/stats"),
    request<Overview>("/api/proxy/dashboard/overview"),
    request<Operations>("/api/proxy/dashboard/operations"),
  ]);
  return { stats, overview, operations };
});
const overview = computed(() => data.value?.overview ?? { next: null, calendar: [], trips: [], crewConflicts: 0 });
const operations = computed(() => data.value?.operations ?? { shortageCount: 0, shortages: [], overdueCount: 0, overdue: [] });
const next = computed(() => overview.value.next);

const zone = { timeZone: "Asia/Bangkok" } as const;
const shortDate = new Intl.DateTimeFormat("th-TH", { day: "numeric", month: "short", ...zone });
const clock = new Intl.DateTimeFormat("th-TH", { hour: "2-digit", minute: "2-digit", ...zone });
const today = new Intl.DateTimeFormat("th-TH", { dateStyle: "long", ...zone }).format(new Date());
const firstName = computed(() => user.value?.name.split(/\s+/)[0] ?? "");

const todo = computed(() => [
  ...(operations.value.shortageCount ? [{
    title: `อุปกรณ์ไม่พอ · ${operations.value.shortageCount} รายการ`, to: "/planning", icon: "solar:danger-triangle-linear", tone: "bg-error text-[#3b0a0a]",
    detail: operations.value.shortages.slice(0, 2).map((item) => `${item.name} −${item.quantity}`).join(" · "),
  }] : []),
  ...(operations.value.overdueCount ? [{
    title: `ค้างคืนเกินกำหนด · ${operations.value.overdueCount} รายการ`, to: can("inventory") ? "/warehouse" : "/rentals", icon: "solar:clock-circle-linear", tone: "bg-warning text-[#2b2800]",
    detail: operations.value.overdue.slice(0, 2).map((item) => item.equipment.name).join(" · "),
  }] : []),
  ...(overview.value.crewConflicts ? [{
    title: `ตารางทีมงานชนกัน · ${overview.value.crewConflicts}`, to: "/crew", icon: "solar:users-group-two-rounded-linear", tone: "bg-primary",
    detail: "มีคนถูกจัดงานซ้อนเวลาใน 14 วันนี้",
  }] : []),
]);

const cards = computed<KpiCard[]>(() => {
  const stats = data.value?.stats;
  if (!stats) return [];
  return [
    ...(stats.revenueThisMonth === undefined ? [] : [
      { label: "รายได้เดือนนี้", value: formatMoney(stats.revenueThisMonth), sub: `เดือนก่อน ${formatMoney(stats.revenueLastMonth)}`, icon: "solar:wallet-linear", tone: "success" as const, to: "/invoices" },
      { label: "ยอดค้างรับ", value: formatMoney(stats.receivables), sub: `เกินกำหนด ${formatMoney(stats.overdue)}`, icon: "solar:bill-list-linear", tone: "warning" as const, to: "/invoices" },
    ]),
    { label: "อุปกรณ์ออกงานอยู่", value: `${formatNumber(stats.equipmentOut)} / ${formatNumber(stats.equipmentTotal)}`, sub: `พร้อมให้เช่า ${formatNumber(stats.equipmentAvailable)} · ซ่อม ${formatNumber(stats.equipmentMaintenance)}`, icon: "solar:box-minimalistic-linear", tone: "primary" },
    { label: "งานใน 14 วัน", value: formatNumber(stats.upcomingJobs), sub: `${formatNumber(stats.activeProjects)} โปรเจกต์ที่ดำเนินอยู่`, icon: "solar:calendar-linear", tone: "secondary" },
  ];
});

const daysUntil = (date: string) => {
  const count = daySpan(dayKey(new Date()), dayKey(date));
  return count <= 0 ? "วันนี้" : `${count} วัน`;
};
</script>
