<template>
  <div class="flex items-center gap-1">
    <button
      type="button"
      class="mx-auto hidden h-10 w-full max-w-md items-center gap-2.5 rounded-xl border border-default bg-muted px-3 text-sm text-muted hover:border-accented sm:flex"
      @click="dialog = 'search'"
    >
      <UIcon name="solar:magnifier-linear" class="size-4.5 shrink-0" />
      <span class="truncate">ค้นหาโปรเจกต์ ลูกค้า อุปกรณ์ เอกสาร…</span>
      <span class="ml-auto hidden gap-1 md:flex"><UKbd value="meta" /><UKbd>K</UKbd></span>
    </button>
    <UButton icon="solar:magnifier-linear" variant="ghost" color="neutral" size="lg" class="ml-auto sm:hidden" aria-label="ค้นหาทั่วระบบ" @click="dialog = 'search'" />
    <UButton icon="solar:book-2-linear" variant="ghost" color="neutral" size="lg" class="hidden sm:inline-flex" aria-label="คู่มือเริ่มต้น" @click="dialog = 'help'" />
    <UButton icon="solar:bell-linear" variant="ghost" color="neutral" size="lg" aria-label="การแจ้งเตือน" @click="showAlerts" />
    <UButton v-if="can('assistant', 'write')" icon="solar:magic-stick-3-linear" variant="soft" size="lg" class="shrink-0 whitespace-nowrap" aria-label="ผู้ช่วย AI" :aria-expanded="assistantOpen" @click="assistantOpen = !assistantOpen"><span class="hidden md:inline">ผู้ช่วย AI</span></UButton>
    <UModal :open="Boolean(dialog)" :title="dialog === 'search' ? 'ค้นหาทั่วระบบ' : dialog === 'alerts' ? 'งานใกล้ถึงกำหนด' : 'คู่มือเริ่มต้น'" @update:open="close">
      <template #body>
        <div class="space-y-3">
          <UAlert v-if="error" color="error" :title="error" />
          <template v-if="dialog === 'search'">
            <form class="flex items-end gap-2" @submit.prevent="find">
              <UFormField label="คำค้น" class="w-full">
                <UInput v-model="query" autofocus class="w-full" minlength="2" maxlength="100" />
              </UFormField>
              <UButton type="submit" :loading="busy" :disabled="query.trim().length < 2">ค้นหา</UButton>
            </form>
            <p v-if="searched && !busy && !error && !results.length" role="status" class="text-muted">ไม่พบผลลัพธ์</p>
            <ul v-if="results.length" class="divide-y divide-default">
              <li v-for="hit in results" :key="`${hit.type}:${hit.id}`" class="py-2">
                <NuxtLink :to="href(hit)" class="text-primary" @click="close(false)">{{ hit.label }}</NuxtLink>
                <span class="ml-2 text-sm text-muted">{{ kinds[hit.type] }} {{ hit.detail }}</span>
              </li>
            </ul>
          </template>
          <template v-else-if="dialog === 'alerts'">
            <p v-if="busy" role="status">กำลังโหลด…</p>
            <p v-else-if="!alerts.length && !error" class="text-muted">ไม่มีงานของคุณที่เลยกำหนดหรือครบกำหนดใน 7 วัน</p>
            <ul v-else class="divide-y divide-default">
              <li v-for="alert in alerts" :key="alert.id" class="py-2">
                <NuxtLink :to="{ path: '/tasks', query: { q: alert.title } }" class="text-primary" @click="close(false)">{{ alert.title }}</NuxtLink>
                <span class="ml-2 text-sm text-muted">{{ formatter.format(new Date(alert.dueAt)) }}</span>
              </li>
            </ul>
          </template>
          <template v-else>
            <ol class="list-decimal space-y-2 pl-5">
              <li>สร้างลูกค้าและโปรเจกต์ แล้วกำหนดช่วงวันใช้งาน</li>
              <li>เปิดงานเช่า เลือกอุปกรณ์และตรวจจำนวนพร้อมใช้ก่อนจอง</li>
              <li>เปิดรายการจองเพื่อเบิกออกงานและรับคืน</li>
              <li>สร้างเอกสารในศูนย์เอกสาร และบันทึกรับชำระจากใบแจ้งหนี้</li>
            </ol>
            <NuxtLink to="/book" class="text-primary" @click="close(false)">แบบคำขอเช่าสำหรับลูกค้า</NuxtLink>
          </template>
        </div>
      </template>
    </UModal>
  </div>
</template>

<script setup lang="ts">
type SearchKind = "projects" | "equipment" | "customers" | "invoices";
interface SearchHit { id: string; type: SearchKind; label: string; detail?: string }
interface TaskAlert { id: string; title: string; dueAt: string }

const { can } = useCan();
const { open: assistantOpen } = useAssistant();
const dialog = ref<"search" | "alerts" | "help">();
const query = ref("");
const results = ref<SearchHit[]>([]);
const alerts = ref<TaskAlert[]>([]);
const error = ref("");
const busy = ref(false);
const searched = ref(false);
const kinds: Record<SearchKind, string> = { projects: "โปรเจกต์", equipment: "อุปกรณ์", customers: "ลูกค้า", invoices: "ใบแจ้งหนี้" };
const formatter = new Intl.DateTimeFormat("th-TH", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Bangkok" });

defineShortcuts({ meta_k: () => { dialog.value = "search"; } });

const href = (hit: SearchHit) => {
  if (hit.type === "customers") return { path: "/customers", query: { q: hit.label } };
  return `/${hit.type === "equipment" ? "catalog" : hit.type}/${encodeURIComponent(hit.id)}`;
};

const find = async () => {
  if (query.value.trim().length < 2 || busy.value) return;
  busy.value = true;
  error.value = "";
  searched.value = true;
  try {
    results.value = await $fetch<SearchHit[]>("/api/proxy/workspace/search", { query: { q: query.value.trim() } });
  } catch {
    results.value = [];
    error.value = "ค้นหาไม่สำเร็จ กรุณาลองใหม่";
  } finally {
    busy.value = false;
  }
};

const showAlerts = async () => {
  dialog.value = "alerts";
  busy.value = true;
  error.value = "";
  try {
    alerts.value = await $fetch<TaskAlert[]>("/api/proxy/workspace/alerts");
  } catch {
    alerts.value = [];
    error.value = "โหลดการแจ้งเตือนไม่สำเร็จ";
  } finally {
    busy.value = false;
  }
};

const close = (isOpen: boolean) => {
  if (!isOpen) {
    dialog.value = undefined;
    error.value = "";
  }
};
</script>
