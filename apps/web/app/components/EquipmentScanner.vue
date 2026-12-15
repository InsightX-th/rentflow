<template>
  <section class="space-y-4">
    <PageHeader
      :title="mode === 'rfid' ? 'RFID Gate' : 'สแกน QR / บาร์โค้ด'"
      :subtitle="mode === 'rfid' ? 'อ่านแท็ก RFID ที่ประตูคลัง แล้วจับคู่กับอุปกรณ์รายชิ้น' : 'ค้นหาอุปกรณ์ด้วยกล้อง เครื่องสแกน USB หรือพิมพ์รหัส'"
    >
      <template v-if="mode === 'qr' && can('inventory')" #actions>
        <UButton to="/scanner/labels" variant="outline" color="neutral" icon="solar:printer-linear">พิมพ์ฉลาก</UButton>
        <UButton to="/warehouse" variant="outline" color="neutral" icon="solar:garage-linear">งานคลัง</UButton>
      </template>
    </PageHeader>
    <UAlert v-if="!can('inventory')" color="warning" title="บัญชีนี้ไม่มีสิทธิ์ดูข้อมูลคลัง" />
    <template v-else>
      <UCard>
        <form class="flex flex-wrap items-end gap-3" @submit.prevent="lookup">
          <UFormField class="w-full sm:w-96" :label="mode === 'rfid' ? 'รหัสแท็ก RFID' : 'รหัส QR บาร์โค้ด หรือหมายเลขประจำเครื่อง'">
            <UInput v-model="code" autofocus maxlength="160" autocomplete="off" size="xl" icon="solar:scanner-linear" class="w-full" />
          </UFormField>
          <UButton type="submit" :loading="scanning" :disabled="!code.trim()">ค้นหา</UButton>
          <UButton v-if="can('inventory', 'write')" variant="soft" type="button" @click="openRegister">ลงทะเบียนอุปกรณ์รายชิ้น</UButton>
          <UButton v-if="mode === 'qr' && cameraSupported && !usingCamera" variant="soft" type="button" @click="startCamera">เปิดกล้อง</UButton>
          <UButton v-if="usingCamera" variant="soft" type="button" @click="stopCamera">ปิดกล้อง</UButton>
        </form>
        <video v-if="usingCamera" ref="video" autoplay muted playsinline class="mt-4 max-h-72 rounded-lg" />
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
            <UButton type="submit" :loading="registerBusy">ลงทะเบียน</UButton>
          </form>
        </template>
      </UModal>
      <UAlert v-if="fault" color="error" :title="fault" />
      <UAlert v-if="saved" color="success" :title="saved" />
      <p v-if="scanned && !matches.length && !fault" role="status">ไม่พบอุปกรณ์สำหรับรหัสนี้</p>
      <UAlert v-if="matches.length > 1" color="warning" title="รหัสตรงกับอุปกรณ์มากกว่าหนึ่งชิ้น กรุณาตรวจหมายเลขประจำเครื่อง" />
      <UCard v-for="unit in matches" :key="unit.id">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div>
            <NuxtLink :to="`/catalog/${unit.equipment.id}`" class="font-medium text-primary">{{ unit.equipment.name }}</NuxtLink>
            <p class="text-sm text-muted">{{ unit.serialNumber }} · {{ unit.warehouse?.name ?? "ไม่ระบุคลัง" }} · {{ operationLabels[unit.status] ?? unit.status }}</p>
          </div>
          <div class="flex flex-wrap gap-2">
            <UButton :to="{ path: '/scanner/labels', query: { unit: unit.id } }" variant="soft" icon="solar:printer-linear">พิมพ์ฉลาก</UButton>
            <UButton v-if="can('inventory', 'write')" variant="soft" @click="edit(unit)">ตั้งรหัสอุปกรณ์</UButton>
          </div>
        </div>
        <form v-if="selected?.id === unit.id" class="mt-4 flex flex-wrap items-end gap-2" @submit.prevent="saveCodes">
          <UFormField label="QR"><UInput v-model="qrCode" maxlength="160" /></UFormField>
          <UFormField label="RFID"><UInput v-model="rfidTag" maxlength="160" /></UFormField>
          <UButton type="submit" :loading="saving">บันทึก</UButton>
          <UButton type="button" variant="ghost" @click="selected = undefined">ยกเลิก</UButton>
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
  equipment: { id: string; name: string; sku: string };
  warehouse: { id: string; name: string } | null;
}

interface CameraDetector {
  detect(video: HTMLVideoElement): Promise<{ rawValue: string }[]>;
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
const usingCamera = ref(false);
const video = ref<HTMLVideoElement>();
const cameraSupported = ref(false);
const registering = ref(false);
const registerBusy = ref(false);
const registerError = ref("");
const registerForm = reactive({ equipmentId: "", warehouseId: "", serialNumber: "", qrCode: "", rfidTag: "" });
const equipmentOptions = ref<{ label: string; value: string }[]>([]);
const warehouseOptions = ref<{ label: string; value: string }[]>([]);
let stream: MediaStream | undefined;
let timer: ReturnType<typeof setTimeout> | undefined;

const detectorClass = () => {
  return (globalThis as { BarcodeDetector?: new (options: { formats: string[] }) => CameraDetector }).BarcodeDetector;
};

onMounted(() => {
  cameraSupported.value = Boolean(detectorClass() && navigator.mediaDevices?.getUserMedia);
});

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

const stopCamera = () => {
  usingCamera.value = false;
  if (timer) clearTimeout(timer);
  stream?.getTracks().forEach(track => track.stop());
  stream = undefined;
};

onBeforeUnmount(stopCamera);

const startCamera = async () => {
  const Detector = detectorClass();
  if (!Detector || usingCamera.value) return;
  usingCamera.value = true;
  fault.value = "";
  try {
    const media = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false });
    if (!usingCamera.value) {
      media.getTracks().forEach(track => track.stop());
      return;
    }
    stream = media;
    await nextTick();
    if (!video.value) return stopCamera();
    video.value.srcObject = media;
    await video.value.play();
    const detector = new Detector({ formats: ["qr_code", "code_128", "ean_13", "ean_8", "code_39", "upc_a", "upc_e"] });
    const read = async () => {
      if (!usingCamera.value || !video.value) return;
      try {
        const [result] = await detector.detect(video.value);
        if (!usingCamera.value) return;
        if (result?.rawValue) {
          code.value = result.rawValue;
          stopCamera();
          await lookup();
        } else {
          timer = setTimeout(read, 200);
        }
      } catch {
        stopCamera();
        fault.value = "อ่านกล้องไม่สำเร็จ ใช้เครื่องสแกนหรือกรอกรหัสแทนได้";
      }
    };
    await read();
  } catch {
    stopCamera();
    fault.value = "เปิดกล้องไม่สำเร็จ กรุณาตรวจสิทธิ์กล้องหรือกรอกรหัส";
  }
};

const edit = (unit: Unit) => {
  selected.value = unit;
  qrCode.value = unit.qrCode ?? "";
  rfidTag.value = unit.rfidTag ?? "";
};

const openRegister = async () => {
  registerError.value = "";
  registerForm.serialNumber = "";
  registerForm.qrCode = props.mode === "qr" ? code.value : "";
  registerForm.rfidTag = props.mode === "rfid" ? activity.value[0]?.code ?? "" : "";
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
  registerBusy.value = true;
  registerError.value = "";
  try {
    const unit = await $fetch<Unit>("/api/proxy/inventory/units", { method: "POST", body: {
      ...registerForm, qrCode: registerForm.qrCode.trim() || null, rfidTag: registerForm.rfidTag.trim() || null,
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
  saving.value = true;
  fault.value = "";
  try {
    const updated = await $fetch<Unit>(`/api/proxy/inventory/units/${encodeURIComponent(id)}`, {
      method: "PATCH", body: { qrCode: qrCode.value.trim() || null, rfidTag: rfidTag.value.trim() || null },
    });
    matches.value = matches.value.map(unit => unit.id === id ? updated : unit);
    selected.value = undefined;
    saved.value = "บันทึกรหัสอุปกรณ์แล้ว";
  } catch (cause) {
    const error = cause as { statusCode?: number };
    fault.value = error.statusCode === 409 ? "รหัสนี้ถูกใช้แล้วหรือมีการแก้ไขพร้อมกัน" : "บันทึกรหัสไม่สำเร็จ";
  } finally {
    saving.value = false;
  }
};
</script>
