<template>
  <component
    :is="item.to && !editable ? NuxtLink : 'button'"
    v-bind="item.to && !editable ? { to: item.to } : { type: 'button' }"
    :draggable="editable || undefined"
    :title="item.hint"
    class="relative flex min-w-0 items-center gap-1 text-left text-xs font-medium hover:brightness-110"
    :class="[narrow ? 'justify-center px-0.5' : 'px-2', item.conflict ? 'bg-[#b32424] text-white' : tone, starts && 'ml-0.5 rounded-l-lg', ends && 'mr-0.5 rounded-r-lg', editable && 'cursor-grab']"
    @click.stop="!(item.to && !editable) && emit('open', item.id)"
    @dragstart="emit('drag', $event)"
  >
    <UIcon v-if="!starts && !narrow" name="solar:alt-arrow-left-linear" class="size-3.5 shrink-0" />
    <UIcon v-if="item.conflict" name="solar:danger-triangle-linear" class="size-3.5 shrink-0" />
    <span :class="narrow && item.short ? '' : 'truncate'">{{ narrow && item.short ? item.short : text }}</span>
    <UIcon v-if="!ends && !narrow" name="solar:alt-arrow-right-linear" class="ml-auto size-3.5 shrink-0" />
  </component>
</template>

<script setup lang="ts">
import { NuxtLink } from "#components";
import type { ScheduleItem } from "~/types/schedule";

defineProps<{ item: ScheduleItem; tone?: string; text: string; starts: boolean; ends: boolean; narrow?: boolean; editable?: boolean }>();
const emit = defineEmits<{ open: [id: string]; drag: [event: DragEvent] }>();
</script>
