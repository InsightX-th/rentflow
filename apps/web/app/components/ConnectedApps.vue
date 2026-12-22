<template>
  <UModal v-model:open="open" title="แอปที่เชื่อมต่อ" description="ให้ Claude Code, Codex หรือโปรแกรมที่รองรับ MCP ใช้ RentFlow แทนคุณ">
    <template #body>
      <div class="space-y-5">
        <section class="space-y-2">
          <h3 class="font-semibold text-highlighted">วิธีเชื่อมต่อ</h3>
          <div v-for="step in steps" :key="step.label" class="space-y-1">
            <p class="text-sm text-muted">{{ step.label }}</p>
            <div class="flex items-center gap-2 rounded-xl bg-muted p-2">
              <code class="min-w-0 flex-1 overflow-x-auto whitespace-nowrap font-mono text-xs text-highlighted">{{ step.command }}</code>
              <UButton size="xs" variant="soft" color="neutral" icon="solar:copy-linear" :aria-label="`คัดลอกคำสั่ง ${step.label}`" @click="copy(step.command)" />
            </div>
          </div>
          <p class="text-sm text-muted">โปรแกรมจะเปิดเบราว์เซอร์มาที่ RentFlow ให้กดอนุญาต แล้วเลือกว่าให้อ่านอย่างเดียวหรือแก้ไขได้ด้วย</p>
        </section>

        <section class="space-y-2">
          <h3 class="font-semibold text-highlighted">ที่เชื่อมต่ออยู่</h3>
          <p v-if="fault" class="text-sm text-error">{{ fault }}</p>
          <p v-else-if="!apps" role="status" class="py-4 text-center text-sm text-muted">กำลังโหลด…</p>
          <p v-else-if="!apps.length" class="rounded-xl border border-dashed border-default p-4 text-center text-sm text-muted">ยังไม่มีแอปที่เชื่อมต่อ</p>
          <ul v-else class="divide-y divide-default rounded-xl border border-default">
            <li v-for="app in apps" :key="app.id" class="flex items-center gap-3 p-3">
              <div class="min-w-0 flex-1">
                <p class="truncate font-medium text-highlighted">{{ app.name }}</p>
                <p class="text-xs text-muted">{{ app.scope === "write" ? "อ่านและแก้ไข" : "อ่านอย่างเดียว" }} · {{ app.redirectHost }} · ใช้ล่าสุด {{ app.lastUsedAt ? formatDateTime(app.lastUsedAt) : "ยังไม่เคยใช้" }}</p>
              </div>
              <UButton size="sm" variant="outline" color="error" :loading="busy === app.id" @click="disconnect(app)">เพิกถอน</UButton>
            </li>
          </ul>
        </section>
      </div>
    </template>
  </UModal>
</template>

<script setup lang="ts">
interface ConnectedApp { id: string; name: string; scope: "read" | "write"; redirectHost: string; lastUsedAt: string | null }
const open = useState("connected-apps", () => false);
const toast = useToast();
const { formatDateTime } = useFormat();
const { busy, run } = useAction();
const apps = ref<ConnectedApp[]>();
const fault = ref("");
const endpoint = `${useRequestURL().origin}/mcp`;
const steps = [
  { label: "Claude Code (แล้วพิมพ์ /mcp เพื่อเข้าสู่ระบบ)", command: `claude mcp add --transport http rentflow ${endpoint}` },
  { label: "Codex", command: `codex mcp add rentflow --url ${endpoint} && codex mcp login rentflow` },
];

const load = async () => {
  fault.value = "";
  try {
    apps.value = await $fetch<ConnectedApp[]>("/api/proxy/me/apps");
  } catch (cause) {
    fault.value = apiError(cause, "โหลดไม่สำเร็จ กรุณาลองใหม่");
  }
};
watch(open, (isOpen) => { if (isOpen) void load(); });

const copy = async (command: string) => {
  await navigator.clipboard.writeText(command);
  toast.add({ title: "คัดลอกแล้ว", color: "success", icon: "solar:check-circle-linear" });
};
const disconnect = async (app: ConnectedApp) => {
  if (await run(app.id, () => $fetch(`/api/proxy/me/apps/${app.id}`, { method: "DELETE" }), `เพิกถอน ${app.name} แล้ว`)) await load();
};
</script>
