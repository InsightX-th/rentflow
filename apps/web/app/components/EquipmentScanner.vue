<template>
  <section class="space-y-4">
    <PageHeader v-if="mode === 'rfid'" title="RFID Gate" subtitle="อ่านแท็ก RFID ที่ประตูคลัง แล้วจับคู่กับอุปกรณ์รายชิ้น" />
    <UAlert v-if="!can('inventory')" color="warning" title="บัญชีนี้ไม่มีสิทธิ์ดูข้อมูลคลัง" />
    <template v-else>
      <UCard>
        <form class="flex flex-wrap items-end gap-3" @submit.prevent="lookup">
          <UFormField class="w-full sm:w-96" :label="mode === 'rfid' ? 'รหัสแท็ก RFID' : 'รหัส QR บาร์โค้ด หรือหมายเลขประจำเครื่อง'">
            <UInput v-model="code" autofocus maxlength="160" autocomplete="off" size="xl" icon="solar:scanner-linear" class="w-full" />
          </UFormField>
          <UButton type="submit" :loading="scanning" :disabled="!code.trim()">ค้นหารหัส</UButton>
          <UButton v-if="can('inventory', 'write')" variant="soft" type="button" @click="openRegister">ลงทะเบียนอุปกรณ์รายชิ้น</UButton>
          <UButton v-if="mode === 'qr' && camera.supported.value" variant="soft" type="button" @click="camera.active.value ? camera.stop() : camera.start()">{{ camera.active.value ? "ปิดกล้อง" : "เปิดกล้อง" }}</UButton>
        </form>
        <video v-if="camera.active.value" :ref="(el) => { camera.video.value = el as HTMLVideoElement }" autoplay muted playsinline class="mt-4 max-h-72 rounded-lg" />
        <p v-if="mode === 'rfid'" class="mt-3 text-sm text-muted">ใช้เครื่องอ่านที่ส่งรหัสเป็นแป้นพิมพ์แล้วกด Enter หรือกรอกรหัสเอง</p>
      </UCard>
      <UModal v-model:open="registering" title="ลงทะเบียนอุปกรณ์รายชิ้น">
        <template #body>
          <form class="space-y-3" @submit.prevent="registerUnit">
            <UAlert v-if="registerError" color="error" :title="registerError" />
            <UFormField label="รุ่นอุปกรณ์" required><USelect v-model="registerForm.equipmentId" :items="equipmentOptions" class="w-full" /></UFormField>
            <UFormField label="คลัง" required><USelect v-model="registerForm.warehouseId" :items="warehouseOptions" class="w-full" /></UFormField>
            <UFormField label="หมายเลขประจำเครื่อง" required><UInput v-model="registerForm.serialNumber" required maxlength="160" class="w-full" /></UFormField>
            <UFormField label="รหัส QR / บาร์โค้ด" help="เว้นว่างไว้ ระบบจะสร้างรหัสให้"><UInput v-model="registerForm.qrCode" maxlength="160" class="w-full" /></UFormField>
            <UFormField label="RFID"><UInput v-model="registerForm.rfidTag" maxlength="160" class="w-full" /></UFormField>
            <UFormField label="สภาพ (%)" help="0–100 เว้นว่างได้ถ้ายังไม่ได้ประเมิน"><NumberInput v-model="registerForm.conditionPercent" min="0" max="100" step="1" class="w-full" /></UFormField>
            <UButton type="submit" :loading="registerBusy">ลงทะเบียน</UButton>
          </form>
        </template>
      </UModal>
      <UAlert v-if="fault || camera.error.value" color="error" :title="fault || camera.error.value" />
      <UAlert v-if="saved" color="success" :title="saved" />
      <p v-if="scanned && !matches.length && !fault" role="status">ไม่พบอุปกรณ์สำหรับรหัสนี้</p>
      <UAlert v-if="matches.length > 1" color="warning" title="รหัสตรงกับอุปกรณ์มากกว่าหนึ่งชิ้น กรุณาตรวจหมายเลขประจำเครื่อง" />
      <UCard v-for="unit in matches" :key="unit.id">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div>
            <NuxtLink :to="`/catalog/${unit.equipment.id}`" class="font-medium text-primary">{{ unit.equipment.name }}</NuxtLink>
            <p class="text-sm text-muted">{{ unit.serialNumber }} · {{ unit.warehouse?.name ?? "ไม่ระบุคลัง" }} · {{ operationLabels[unit.status] ?? unit.status }} · สภาพ {{ unit.conditionPercent == null ? "ยังไม่ประเมิน" : `${unit.conditionPercent}%` }}</p>
          </div>
          <div class="flex flex-wrap gap-2">
            <UButton :to="{ path: '/scanner/labels', query: { unit: unit.id } }" variant="soft" icon="solar:printer-linear">พิมพ์ฉลาก</UButton>
            <UButton v-if="can('inventory', 'write')" variant="soft" @click="edit(unit)">แก้รหัสและสภาพ</UButton>
          </div>
        </div>
        <form v-if="selected?.id === unit.id" class="mt-4 flex flex-wrap items-end gap-2" @submit.prevent="saveCodes">
          <UFormField label="QR"><UInput v-model="qrCode" maxlength="160" /></UFormField>
          <UFormField label="RFID"><UInput v-model="rfidTag" maxlength="160" /></UFormField>
          <UFormField label="สภาพ (%)"><NumberInput v-model="conditionPercent" min="0" max="100" step="1" class="w-28" /></UFormField>
          <UButton type="submit" :loading="saving">บันทึก</UButton>
          <UButton type="button" variant="soft" color="neutral" @click="selected = undefined">ยกเลิก</UButton>
        </form>
      </UCard>
      <UCard v-if="mode === 'rfid' && activity.length">
        <h2 class="mb-2 font-semibold">ผลการอ่านรอบนี้</h2>
        <ul class="space-y-2">
          <li v-for="(entry, index) in activity" :key="index">{{ entry.time }} · {{ entry.code }} · พบ {{ entry.found }} ชิ้น</li>
        </ul>
      </UCard>
    </template>
  </section>
</template>

<script setup lang="ts">
import { operationLabels } from "~/config/operations";

interface Unit {
  id: string;
  serialNumber: string;
  status: string;
  qrCode: string | null;
  rfidTag: string | null;
  conditionPercent: number | null;
  equipment: { id: string; name: string; sku: string };
  warehouse: { id: string; name: string } | null;
}

const props = defineProps<{ mode: "qr" | "rfid" }>();
const { can } = useCan();
const code = ref("");
const matches = ref<Unit[]>([]);
const activity = ref<{ code: string; found: number; time: string }[]>([]);
const scanning = ref(false);
const scanned = ref(false);
const fault = ref("");
const saved = ref("");
const selected = ref<Unit>();
const saving = ref(false);
const qrCode = ref("");
const rfidTag = ref("");
const conditionPercent = ref("");
/** Blank means "not assessed"; anything else must be a whole number from 0 to 100. */
const conditionValue = (value: string | number): number | null | undefined => {
  const text = String(value).trim();
  if (!text) return null;
  const number = Number(text);
  return Number.isInteger(number) && number >= 0 && number <= 100 ? number : undefined;
};
const registering = ref(false);
const registerBusy = ref(false);
const registerError = ref("");
const registerForm = reactive({ equipmentId: "", warehouseId: "", serialNumber: "", qrCode: "", rfidTag: "", conditionPercent: "" });
const equipmentOptions = ref<{ label: string; value: string }[]>([]);
const warehouseOptions = ref<{ label: string; value: string }[]>([]);

const lookup = async () => {
  const value = code.value.trim();
  if (!value || scanning.value) return;
  scanning.value = true;
  fault.value = "";
  saved.value = "";
  selected.value = undefined;
  matches.value = [];
  try {
    matches.value = await $fetch<Unit[]>("/api/proxy/inventory/units", { query: { code: value, mode: props.mode } });
    scanned.value = true;
    if (props.mode === "rfid") {
      activity.value.unshift({ code: value, found: matches.value.length, time: new Date().toLocaleTimeString("th-TH") });
      if (activity.value.length > 20) activity.value.pop();
      code.value = "";
    }
  } catch {
    fault.value = "ค้นหารหัสอุปกรณ์ไม่สำเร็จ";
  } finally {
    scanning.value = false;
  }
};

const camera = useCodeCamera((found) => {
  camera.stop();
  code.value = found;
  void lookup();
});

const edit = (unit: Unit) => {
  selected.value = unit;
  qrCode.value = unit.qrCode ?? "";
  rfidTag.value = unit.rfidTag ?? "";
  conditionPercent.value = unit.conditionPercent == null ? "" : String(unit.conditionPercent);
};

const openRegister = async () => {
  registerError.value = "";
  registerForm.serialNumber = "";
  registerForm.qrCode = props.mode === "qr" ? code.value : "";
  registerForm.rfidTag = props.mode === "rfid" ? activity.value[0]?.code ?? "" : "";
  registerForm.conditionPercent = "";
  registering.value = true;
  try {
    const [equipment, warehouses] = await Promise.all([
      $fetch<{ items: { id: string; name: string; sku: string }[] }>("/api/proxy/equipment", { query: { pageSize: 100 } }),
      $fetch<{ id: string; name: string; isActive: boolean }[]>("/api/proxy/inventory/warehouses"),
    ]);
    equipmentOptions.value = equipment.items.map(item => ({ value: item.id, label: `${item.name} (${item.sku})` }));
    warehouseOptions.value = warehouses.filter(item => item.isActive).map(item => ({ value: item.id, label: item.name }));
  } catch {
    registerError.value = "โหลดรายการอุปกรณ์และคลังไม่สำเร็จ";
  }
};

const registerUnit = async () => {
  if (registerBusy.value || !registerForm.equipmentId || !registerForm.warehouseId || !registerForm.serialNumber.trim()) return;
  const condition = conditionValue(registerForm.conditionPercent);
  if (condition === undefined) {
    registerError.value = "สภาพต้องเป็นจำนวนเต็ม 0 ถึง 100";
    return;
  }
  registerBusy.value = true;
  registerError.value = "";
  try {
    const unit = await $fetch<Unit>("/api/proxy/inventory/units", { method: "POST", body: {
      ...registerForm, qrCode: registerForm.qrCode.trim() || null, rfidTag: registerForm.rfidTag.trim() || null,
      conditionPercent: condition,
    } });
    matches.value = [unit];
    registering.value = false;
    saved.value = "ลงทะเบียนอุปกรณ์แล้ว";
  } catch (cause) {
    const error = cause as { data?: { message?: unknown } };
    registerError.value = typeof error.data?.message === "string" ? error.data.message : "ลงทะเบียนไม่สำเร็จ";
  } finally {
    registerBusy.value = false;
  }
};

const saveCodes = async () => {
  if (!selected.value || saving.value) return;
  const { id } = selected.value;
  const condition = conditionValue(conditionPercent.value);
  if (condition === undefined) {
    fault.value = "สภาพต้องเป็นจำนวนเต็ม 0 ถึง 100";
    return;
  }
  saving.value = true;
  fault.value = "";
  try {
    const updated = await $fetch<Unit>(`/api/proxy/inventory/units/${encodeURIComponent(id)}`, {
      method: "PATCH", body: { qrCode: qrCode.value.trim() || null, rfidTag: rfidTag.value.trim() || null, conditionPercent: condition },
    });
    matches.value = matches.value.map(unit => unit.id === id ? updated : unit);
    selected.value = undefined;
    saved.value = "บันทึกรหัสและสภาพอุปกรณ์แล้ว";
  } catch (cause) {
    const error = cause as { statusCode?: number };
    fault.value = error.statusCode === 409 ? "รหัสนี้ถูกใช้แล้วหรือมีการแก้ไขพร้อมกัน" : "บันทึกรหัสไม่สำเร็จ";
  } finally {
    saving.value = false;
  }
};
</script>
