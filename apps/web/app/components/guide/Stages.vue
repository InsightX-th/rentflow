<template>
  <UContainer class="max-w-7xl">
    <div class="panel p-3 sm:p-4">
      <UTabs
        :items="items"
        default-value="setup"
        color="primary"
        size="lg"
        aria-label="ขั้นตอนของหนึ่งงาน"
        :ui="{
          root: 'gap-5',
          list: 'overflow-x-auto rounded-2xl bg-elevated p-1.5',
          indicator: 'rounded-xl shadow-none',
          trigger: 'shrink-0 grow rounded-xl py-2.5 text-base data-[state=inactive]:text-toned data-[state=active]:text-white',
        }"
      >
        <template #content="{ item }">
          <div class="grid gap-5 px-1 pb-1 sm:px-2 md:grid-cols-[minmax(0,1fr)_auto] md:items-end">
            <div>
              <p class="text-sm text-muted">ผู้ทำ: {{ item.stage.who }}</p>
              <ol class="mt-3 grid gap-x-8 gap-y-3 md:grid-cols-3">
                <li v-for="(step, index) in item.stage.steps" :key="step" class="flex gap-3 text-[17px]/7 font-medium text-highlighted">
                  <UBadge color="primary" class="mt-0.5 size-6 shrink-0 justify-center rounded-full p-0 font-bold">{{ index + 1 }}</UBadge>
                  {{ step }}
                </li>
              </ol>
            </div>
            <UButton :to="`#${item.stage.id}`" variant="soft" size="lg" trailing-icon="solar:arrow-right-linear" class="w-fit">อ่านวิธีทำ</UButton>
          </div>
        </template>
      </UTabs>
    </div>
  </UContainer>
</template>

<script setup lang="ts">
import { GUIDE_STAGES } from "~/config/guide";

const items = GUIDE_STAGES.map((stage) => ({ label: stage.label, icon: stage.icon, value: stage.id, stage }));
</script>
