<template>
  <ol class="panel flex overflow-x-auto p-3" aria-label="ขั้นตอนของโปรเจกต์">
    <li v-for="(stage, index) in PROJECT_STAGES" :key="stage" ref="steps" class="flex min-w-24 flex-1 flex-col items-center gap-1.5 text-center text-xs" :aria-current="index === current ? 'step' : undefined">
      <span class="flex w-full items-center" aria-hidden="true">
        <i class="h-0.5 flex-1" :class="index === 0 ? 'bg-transparent' : index <= current ? 'bg-primary' : 'bg-accented'" />
        <span class="grid size-7 place-items-center rounded-full text-xs font-semibold" :class="index < current ? 'bg-primary text-white' : index === current ? 'bg-primary text-white ring-4 ring-primary/25' : 'bg-elevated text-muted'">
          <UIcon v-if="index < current" name="solar:check-read-linear" class="size-4" /><template v-else>{{ index + 1 }}</template>
        </span>
        <i class="h-0.5 flex-1" :class="index === PROJECT_STAGES.length - 1 ? 'bg-transparent' : index < current ? 'bg-primary' : 'bg-accented'" />
      </span>
      <span :class="index === current ? 'font-semibold text-primary' : 'text-muted'">{{ t(`projectStatus.${stage}`) }}</span>
    </li>
  </ol>
</template>

<script setup lang="ts">
import { PROJECT_STAGES } from "@rentflow/shared";

const props = defineProps<{ status: string }>();
const { t } = useI18n();
/** -1 for cancelled projects: no step is reached. */
const current = computed(() => PROJECT_STAGES.findIndex((stage) => stage === props.status));
const steps = useTemplateRef<HTMLElement[]>("steps");
/** On phones the strip is wider than the screen, so bring the current step into view. */
const reveal = () => {
  const step = steps.value?.[current.value];
  const strip = step?.parentElement;
  if (step && strip) strip.scrollLeft = step.offsetLeft - strip.offsetLeft - strip.clientWidth / 2 + step.clientWidth / 2;
};
onMounted(reveal);
watch(current, () => nextTick(reveal));
</script>
