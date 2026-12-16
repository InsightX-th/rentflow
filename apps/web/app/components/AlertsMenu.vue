<template>
  <UPopover v-model:open="open" :content="{ align: 'end' }">
    <UButton icon="solar:bell-linear" variant="ghost" color="neutral" size="lg" class="relative" :aria-label="unread ? `การแจ้งเตือน ยังไม่อ่าน ${unread} เรื่อง` : 'การแจ้งเตือน'">
      <span v-if="unread" class="absolute right-0.5 top-0.5 grid h-4.5 min-w-4.5 place-items-center rounded-full bg-[#c92a2a] px-1 text-xs/none font-semibold text-white tabular-nums" aria-hidden="true">{{ unread > 99 ? "99+" : unread }}</span>
    </UButton>
    <template #content>
      <section class="flex max-h-[min(34rem,80dvh)] w-[min(25rem,calc(100vw-1.5rem))] flex-col" aria-label="การแจ้งเตือน">
        <header class="flex items-center gap-2 border-b border-default px-4 py-2.5">
          <h2 class="mr-auto font-semibold text-highlighted">การแจ้งเตือน</h2>
          <UButton v-if="unread" variant="ghost" color="neutral" size="sm" icon="solar:check-read-linear" @click="markRead(alerts.map(({ id }) => id))">อ่านทั้งหมด</UButton>
        </header>
        <div v-if="error" class="p-6 text-center text-sm"><p class="mb-3">โหลดการแจ้งเตือนไม่สำเร็จ</p><UButton variant="soft" @click="refresh()">ลองใหม่</UButton></div>
        <p v-else-if="!alerts.length" class="p-8 text-center text-sm text-muted">ไม่มีเรื่องที่ต้องจัดการ</p>
        <ul v-else class="divide-y divide-default overflow-y-auto">
          <li v-for="alert in alerts" :key="alert.id">
            <NuxtLink :to="alert.to" class="flex gap-3 px-4 py-3 hover:bg-muted" :class="isRead(alert.id) && 'opacity-60'" @click="markRead([alert.id]); open = false">
              <i class="mt-1.5 size-2.5 shrink-0 rounded-full" :class="isRead(alert.id) ? 'bg-accented' : tones[alert.tone]" />
              <span class="min-w-0"><span class="block text-sm font-semibold text-highlighted">{{ alert.title }}<span v-if="!isRead(alert.id)" class="sr-only"> ยังไม่อ่าน</span></span><span class="line-clamp-2 text-sm text-toned">{{ alert.detail }}</span><time class="text-xs text-muted" :datetime="alert.at">{{ when(alert.at) }}</time></span>
            </NuxtLink>
          </li>
        </ul>
      </section>
    </template>
  </UPopover>
</template>

<script setup lang="ts">
interface Alert { id: string; tone: "error" | "warning" | "success"; title: string; detail: string; at: string; to: string }

const { user } = useAuth();
const route = useRoute();
const open = ref(false);
/** Not worth holding the page back for, so it loads in the browser. */
const { data: alerts, error, refresh } = useFetch<Alert[]>("/api/proxy/workspace/alerts", { server: false, default: () => [] });
watch(() => route.path, () => refresh());
watch(open, (isOpen) => { if (isOpen) void refresh(); });
let timer: ReturnType<typeof setInterval> | undefined;
onMounted(() => { timer = setInterval(() => { if (!document.hidden) void refresh(); }, 120_000); });
onBeforeUnmount(() => clearInterval(timer));

// ponytail: what has been read is remembered per browser; keep it on the user record if people ask for it across devices.
const key = `rentflow_alerts_read_${user.value?.id ?? ""}`;
const read = ref<string[]>([]);
onMounted(() => {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(key) ?? "[]");
    if (Array.isArray(saved)) read.value = saved.filter((id) => typeof id === "string");
  } catch {
    read.value = [];
  }
});
const isRead = (id: string) => read.value.includes(id);
const unread = computed(() => alerts.value.filter(({ id }) => !isRead(id)).length);
/** Solved alerts drop out of the list here, so it never grows. */
const markRead = (ids: string[]) => {
  read.value = alerts.value.map(({ id }) => id).filter((id) => isRead(id) || ids.includes(id));
  localStorage.setItem(key, JSON.stringify(read.value));
};

const tones = { error: "bg-[#c92a2a]", warning: "bg-[#e0a100]", success: "bg-success" };
const relative = new Intl.RelativeTimeFormat("th-TH", { numeric: "auto" });
const when = (value: string) => {
  const minutes = Math.round((Date.parse(value) - Date.now()) / 60_000);
  if (Math.abs(minutes) < 60) return relative.format(minutes, "minute");
  return Math.abs(minutes) < 1440 ? relative.format(Math.round(minutes / 60), "hour") : relative.format(daySpan(dayKey(new Date()), dayKey(value)), "day");
};
</script>
