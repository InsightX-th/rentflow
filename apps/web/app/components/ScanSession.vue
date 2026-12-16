<template>
  <div class="space-y-4">
    <UAlert v-if="!can('rentals', 'write')" color="warning" title="บัญชีนี้ไม่มีสิทธิ์เบิกหรือรับคืนอุปกรณ์" />
    <template v-else>
      <div class="panel grid gap-3 p-4 sm:grid-cols-2">
        <UFormField label="โปรเจกต์">
          <USelect v-model="projectId" :items="projects" :disabled="dirty" :placeholder="projects.length ? 'เลือกโปรเจกต์' : isOut ? 'ไม่มีงานรอเบิก' : 'ไม่มีของค้างคืน'" size="lg" class="w-full" />
        </UFormField>
        <UFormField v-if="isOut" label="เบิกจากคลัง">
          <USelect v-model="warehouseId" :items="warehouses" :disabled="dirty" placeholder="เลือกคลัง" size="lg" class="w-full" />
        </UFormField>
      </div>
      <ErrorState v-if="error" message="โหลดรายการไม่สำเร็จ" @retry="refresh()" />
      <UAlert v-if="truncated" color="warning" title="มีรายการมากกว่า 100 รายการ แสดงเฉพาะ 100 รายการล่าสุด" />

      <template v-if="ready">
        <div class="panel space-y-3 p-4">
          <form class="flex flex-wrap items-end gap-2" @submit.prevent="submit">
            <UFormField :label="isOut ? 'สแกนของที่จะเบิก' : 'สแกนของที่รับคืน'" class="min-w-0 flex-1 basis-60">
              <UInput v-model="code" autofocus autocomplete="off" maxlength="160" size="xl" icon="solar:scanner-linear" placeholder="ยิงบาร์โค้ด หรือพิมพ์รหัสแล้วกด Enter" class="w-full" />
            </UFormField>
            <UButton v-if="camera.supported.value" type="button" size="xl" variant="soft" :icon="camera.active.value ? 'solar:camera-square-linear' : 'solar:camera-linear'" @click="camera.active.value ? camera.stop() : camera.start()">{{ camera.active.value ? "ปิดกล้อง" : "เปิดกล้อง" }}</UButton>
          </form>
          <video v-if="camera.active.value" :ref="(el) => { camera.video.value = el as HTMLVideoElement }" autoplay muted playsinline class="max-h-72 w-full rounded-xl bg-black object-cover" />
          <UAlert v-if="camera.error.value" color="error" :title="camera.error.value" />
          <!-- Large and coloured: whoever is scanning looks at the equipment, not the screen. -->
          <p v-if="result" :key="result.id" role="status" aria-live="assertive" class="flex items-center gap-3 rounded-xl p-4 text-lg font-bold" :class="result.ok ? 'kpi-success' : 'kpi-error'">
            <UIcon :name="result.ok ? 'solar:check-circle-linear' : 'solar:close-circle-linear'" class="size-8 shrink-0" />
            <span class="min-w-0">{{ result.text }}<span class="block truncate font-mono text-sm font-normal opacity-90">{{ result.code }}</span></span>
          </p>
        </div>

        <div class="flex items-center justify-between gap-3 text-sm">
          <h2 class="font-semibold text-highlighted">{{ isOut ? "รายการที่ต้องเบิก" : "ของที่ยังไม่คืน" }}</h2>
          <span class="tabular-nums">{{ done }} / {{ target }} ชิ้น</span>
        </div>
        <ul class="space-y-2">
          <li v-for="booking in bookings" :key="booking.id" class="panel p-4" :class="lineTotal(lines[booking.id]) === booking.qty && 'border-success'">
            <div class="flex items-start justify-between gap-3">
              <div class="min-w-0"><p class="font-semibold text-highlighted">{{ booking.equipment.name }}</p><p class="font-mono text-xs text-muted">{{ booking.equipment.sku }}</p></div>
              <span class="shrink-0 text-lg font-bold tabular-nums" :class="lineTotal(lines[booking.id]) === booking.qty && 'text-success'">{{ lineTotal(lines[booking.id]) }} / {{ booking.qty }}</span>
            </div>
            <div class="mt-2 h-2 overflow-hidden rounded-full bg-accented"><div class="h-full rounded-full bg-success transition-[width]" :style="{ width: `${lineTotal(lines[booking.id]) / booking.qty * 100}%` }" /></div>
            <div v-if="lines[booking.id]?.units.length" class="mt-3 flex flex-wrap gap-1.5">
              <UButton v-for="unit in lines[booking.id]?.units" :key="unit.id" type="button" size="sm" variant="soft" color="neutral" trailing-icon="solar:close-circle-linear" class="font-mono" :aria-label="`เอา ${unit.code} ออก`" @click="remove(booking.id, unit.id)">{{ unit.code }}</UButton>
            </div>
            <p v-if="!isOut && waiting(booking).length" class="mt-2 text-xs text-muted">ยังไม่สแกน: {{ waiting(booking).join(", ") }}</p>
            <div v-if="countable(booking) > 0" class="mt-3 flex items-center gap-2 text-sm">
              <span class="mr-auto text-muted">ชิ้นที่ไม่มีรหัส</span>
              <UButton type="button" variant="outline" color="neutral" icon="solar:minus-circle-linear" :aria-label="`ลดจำนวน ${booking.equipment.name}`" :disabled="!lines[booking.id]?.counted" @click="count(booking, -1)" />
              <b class="w-8 text-center tabular-nums">{{ lines[booking.id]?.counted ?? 0 }}</b>
              <UButton type="button" variant="outline" color="neutral" icon="solar:add-circle-linear" :aria-label="`เพิ่มจำนวน ${booking.equipment.name}`" :disabled="(lines[booking.id]?.counted ?? 0) >= countable(booking)" @click="count(booking, 1)" />
            </div>
          </li>
        </ul>

        <div class="sticky bottom-0 z-10 space-y-2 rounded-2xl border border-default bg-elevated p-3 shadow-lg">
          <UAlert v-if="fault" color="error" :title="fault" />
          <p v-if="done && done < target" class="text-sm text-muted">{{ isOut ? `อีก ${target - done} ชิ้นจะยังรอเบิก` : `อีก ${target - done} ชิ้นจะยังค้างคืน` }}</p>
          <div class="flex gap-2">
            <UButton type="button" variant="outline" color="neutral" size="xl" :disabled="!dirty || saving" @click="clear">ล้าง</UButton>
            <UButton type="button" size="xl" block :loading="saving" :disabled="!done" @click="confirm">{{ isOut ? "ยืนยันเบิกออก" : "ยืนยันรับคืน" }} {{ done }} ชิ้น</UButton>
          </div>
        </div>
      </template>
    </template>
  </div>
</template>

<script setup lang="ts">
import type { Paginated, Warehouse } from "~/types/api";

const props = defineProps<{ direction: ScanDirection }>();
const isOut = computed(() => props.direction === "OUT");

const { can } = useCan();
const toast = useToast();
const route = useRoute();
const request = useRequestFetch();

type Booking = ScanBooking & { project: { id: string; code: string; name: string } };
const { data, error, refresh } = await useAsyncData(`scan-${props.direction}`, async () => {
  const [rentals, places] = await Promise.all([
    request<Paginated<Booking>>("/api/proxy/rentals", { query: { status: isOut.value ? "RESERVED" : "OUT", pageSize: 100 } }),
    request<Warehouse[]>("/api/proxy/inventory/warehouses"),
  ]);
  return { rentals, places };
});
const all = computed(() => data.value?.rentals.items ?? []);
const truncated = computed(() => (data.value?.rentals.total ?? 0) > all.value.length);
const projects = computed(() => [...new Map(all.value.map(({ project }) => [project.id, { value: project.id, label: `${project.code} · ${project.name}` }])).values()]);
const warehouses = computed(() => (data.value?.places ?? []).filter((place) => place.isActive).map((place) => ({ value: place.id, label: place.name })));

const projectId = ref(projects.value.find((item) => item.value === route.query.project)?.value);
const warehouseId = ref(warehouses.value.length === 1 ? warehouses.value[0]?.value : undefined);
const ready = computed(() => Boolean(projectId.value && (!isOut.value || warehouseId.value)));
const bookings = computed(() => all.value.filter((row) => row.project.id === projectId.value));

const lines = ref<ScanLines>({});
const done = computed(() => Object.values(lines.value).reduce((sum, line) => sum + lineTotal(line), 0));
const target = computed(() => bookings.value.reduce((sum, row) => sum + row.qty, 0));
const dirty = computed(() => done.value > 0);
const lineOf = (id: string): ScanLine => lines.value[id] ??= { units: [], counted: 0 };

const outside = (booking: ScanBooking) => booking.units.filter((link) => !link.returnedAt);
const waiting = (booking: ScanBooking) => outside(booking)
  .filter((link) => !lines.value[booking.id]?.units.some(({ id }) => id === link.unitId)).map((link) => link.unit.serialNumber);
/** Pieces that may be counted by hand. On return, only those that left without a serial number. */
const countable = (booking: ScanBooking) => isOut.value
  ? booking.qty - (lines.value[booking.id]?.units.length ?? 0) : booking.qty - outside(booking).length;

const fault = ref("");
const result = ref<{ id: number; ok: boolean; text: string; code: string }>();
let audio: AudioContext | undefined;
const report = (ok: boolean, text: string, scanned: string) => {
  result.value = { id: Date.now(), ok, text, code: scanned };
  try {
    audio ??= new AudioContext();
    const [tone, volume] = [audio.createOscillator(), audio.createGain()];
    tone.frequency.value = ok ? 880 : 220;
    volume.gain.value = 0.1;
    tone.connect(volume).connect(audio.destination);
    tone.start();
    tone.stop(audio.currentTime + (ok ? 0.1 : 0.35));
  } catch { /* Sound is a bonus; the message is already on screen. */ }
  if (!ok) navigator.vibrate?.(200);
};

/** Scans are handled one after another: a hand scanner is faster than the network. */
let queue = Promise.resolve();
const handle = async (scanned: string) => {
  let found: ScanUnit[];
  try {
    found = await $fetch<ScanUnit[]>("/api/proxy/inventory/units", { query: { code: scanned } });
  } catch {
    return report(false, "ค้นหารหัสไม่สำเร็จ กรุณาสแกนใหม่", scanned);
  }
  const [unit, other] = found;
  if (!unit) return report(false, "ไม่พบรหัสนี้ในระบบ", scanned);
  if (other) return report(false, "รหัสนี้ตรงกับหลายชิ้น กรุณาใช้หมายเลขประจำเครื่อง", scanned);
  const place = placeScan(unit, bookings.value, lines.value, props.direction, warehouseId.value ?? "");
  if ("error" in place) return report(false, place.error, scanned);
  lineOf(place.bookingId).units.push({ id: unit.id, code: unitCode(unit) });
  report(true, unit.equipment.name, scanned);
};
const scan = (scanned: string) => { queue = queue.then(() => saving.value ? undefined : handle(scanned)); };
const submit = () => {
  const scanned = code.value.trim();
  code.value = "";
  if (scanned) scan(scanned);
};
const code = ref("");
const camera = useCodeCamera(scan);

const remove = (bookingId: string, unitId: string) => {
  const line = lineOf(bookingId);
  line.units = line.units.filter(({ id }) => id !== unitId);
};
const count = (booking: ScanBooking, step: number) => {
  const line = lineOf(booking.id);
  line.counted = Math.min(countable(booking), Math.max(0, line.counted + step));
};
const clear = () => {
  lines.value = {};
  result.value = undefined;
  fault.value = "";
};

const saving = ref(false);
const confirm = async () => {
  if (saving.value) return;
  saving.value = true;
  fault.value = "";
  try {
    const { moved } = await $fetch<{ moved: number }>("/api/proxy/rentals/scan", { method: "POST", body: {
      direction: props.direction, projectId: projectId.value, warehouseId: isOut.value ? warehouseId.value : undefined,
      lines: Object.entries(lines.value).filter(([, line]) => lineTotal(line)).map(([reservationId, line]) =>
        ({ reservationId, qty: lineTotal(line), unitIds: line.units.map(({ id }) => id) })),
    } });
    camera.stop();
    clear();
    await refresh();
    if (!bookings.value.length) projectId.value = undefined;
    toast.add({ title: `${isOut.value ? "เบิกออก" : "รับคืน"}แล้ว ${moved} ชิ้น`, color: "success" });
  } catch (cause) {
    const message = (cause as { data?: { message?: string | string[] } }).data?.message;
    fault.value = (Array.isArray(message) ? message[0] : message) ?? "บันทึกไม่สำเร็จ กรุณาลองใหม่";
  } finally {
    saving.value = false;
  }
};

const mayLeave = () => !dirty.value || window.confirm("มีของที่สแกนแล้วแต่ยังไม่ยืนยัน ออกจากหน้านี้ไหม");
onBeforeRouteLeave(mayLeave);
onBeforeRouteUpdate(mayLeave);
</script>
