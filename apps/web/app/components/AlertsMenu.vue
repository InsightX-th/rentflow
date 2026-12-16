<template>
  <UPopover v-model:open="open" :content="{ align: 'end' }">
    <UButton icon="solar:bell-linear" variant="ghost" color="neutral" size="lg" class="relative" :aria-label="unread ? `การแจ้งเตือน ยังไม่อ่าน ${unread} เรื่อง` : 'การแจ้งเตือน'">
      <span v-if="unread" class="absolute right-0.5 top-0.5 grid h-4.5 min-w-4.5 place-items-center rounded-full bg-[#c92a2a] px-1 text-xs/none font-semibold text-white tabular-nums" aria-hidden="true">{{ unread > 99 ? "99+" : unread }}</span>
    </UButton>
    <template #content>
      <section class="flex max-h-[min(34rem,80dvh)] w-[min(25rem,calc(100vw-1.5rem))] flex-col" aria-label="การแจ้งเตือน">
        <header class="flex items-center gap-2 border-b border-default px-4 py-2.5">
          <h2 class="mr-auto font-semibold text-highlighted">การแจ้งเตือน</h2>
          <UButton v-if="unread" variant="ghost" color="neutral" size="sm" icon="solar:check-read-linear" @click="markRead(shown.map(({ id }) => id))">อ่านทั้งหมด</UButton>
          <UButton v-if="shown.length" variant="ghost" color="error" size="sm" icon="solar:trash-bin-minimalistic-linear" @click="remove(shown.map(({ id }) => id))">ลบทั้งหมด</UButton>
        </header>
        <div v-if="error" class="p-6 text-center text-sm"><p class="mb-3">โหลดการแจ้งเตือนไม่สำเร็จ</p><UButton variant="soft" @click="refresh()">ลองใหม่</UButton></div>
        <p v-else-if="!shown.length" class="p-8 text-center text-sm text-muted">ไม่มีเรื่องที่ต้องจัดการ</p>
        <ul v-else class="divide-y divide-default overflow-y-auto">
          <li v-for="alert in shown" :key="alert.id" class="flex items-start hover:bg-muted">
            <NuxtLink :to="alert.to" class="flex min-w-0 flex-1 gap-3 py-3 pl-4" :class="isRead(alert.id) && 'opacity-60'" @click="markRead([alert.id]); open = false">
              <i class="mt-1.5 size-2.5 shrink-0 rounded-full" :class="isRead(alert.id) ? 'bg-accented' : tones[alert.tone]" />
              <span class="min-w-0"><span class="block text-sm font-semibold text-highlighted">{{ alert.title }}<span v-if="!isRead(alert.id)" class="sr-only"> ยังไม่อ่าน</span></span><span class="line-clamp-2 text-sm text-toned">{{ alert.detail }}</span><time class="text-xs text-muted" :datetime="alert.at">{{ when(alert.at) }}</time></span>
            </NuxtLink>
            <UButton variant="ghost" color="neutral" size="sm" icon="solar:close-circle-linear" class="m-2 shrink-0 text-dimmed" :aria-label="`ลบ ${alert.title} ${alert.detail}`" @click="remove([alert.id])" />
          </li>
        </ul>
        <footer v-if="alerts.length > shown.length" class="border-t border-default p-2 text-center"><UButton variant="link" size="sm" @click="removed = []; save()">แสดงที่ลบไว้ ({{ alerts.length - shown.length }})</UButton></footer>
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
const { data: alerts, error, status, refresh } = useFetch<Alert[]>("/api/proxy/workspace/alerts", { server: false, default: () => [] });
watch(() => route.path, () => refresh());
watch(open, (isOpen) => { if (isOpen) void refresh(); });
let timer: ReturnType<typeof setInterval> | undefined;
onMounted(() => { timer = setInterval(() => { if (!document.hidden) void refresh(); }, 120_000); });
onBeforeUnmount(() => clearInterval(timer));

// ponytail: read and removed are remembered per browser; keep them on the user record if people ask for it across devices.
const key = `rentflow_alerts_${user.value?.id ?? ""}`;
const read = ref<string[]>([]);
const removed = ref<string[]>([]);
const save = () => localStorage.setItem(key, JSON.stringify({ read: read.value, removed: removed.value }));
const texts = (value: unknown) => Array.isArray(value) ? value.filter((item) => typeof item === "string") : [];
onMounted(() => {
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? "{}") as { read?: unknown; removed?: unknown } | null;
    read.value = texts(saved?.read);
    removed.value = texts(saved?.removed);
  } catch {
    // Unreadable: start over with everything unread.
  }
});
// A solved problem is forgotten, so it is news again if it comes back. A failed load solves nothing.
watch([alerts, status], () => {
  if (status.value !== "success" || error.value) return;
  const current = new Set(alerts.value.map(({ id }) => id));
  read.value = read.value.filter((id) => current.has(id));
  removed.value = removed.value.filter((id) => current.has(id));
  save();
});
const shown = computed(() => alerts.value.filter(({ id }) => !removed.value.includes(id)));
const isRead = (id: string) => read.value.includes(id);
const unread = computed(() => shown.value.filter(({ id }) => !isRead(id)).length);
const markRead = (ids: string[]) => {
  read.value = [...new Set([...read.value, ...ids])];
  save();
};
/** Only takes them off this list; the late equipment or unpaid invoice itself stays as it is. */
const remove = (ids: string[]) => {
  removed.value = [...new Set([...removed.value, ...ids])];
  markRead(ids);
};

const tones = { error: "bg-[#c92a2a]", warning: "bg-[#e0a100]", success: "bg-success" };
const relative = new Intl.RelativeTimeFormat("th-TH", { numeric: "auto" });
const when = (value: string) => {
  const minutes = Math.round((Date.parse(value) - Date.now()) / 60_000);
  if (Math.abs(minutes) < 60) return relative.format(minutes, "minute");
  return Math.abs(minutes) < 1440 ? relative.format(Math.round(minutes / 60), "hour") : relative.format(daySpan(dayKey(new Date()), dayKey(value)), "day");
};
</script>
