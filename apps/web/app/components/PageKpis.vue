<template>
  <KpiTiles v-if="cards.length" :cards="cards" />
</template>

<script setup lang="ts">
import { kpiBuilders } from "~/config/kpis";

const props = defineProps<{ page: string }>();
const { formatMoney, formatNumber } = useFormat();
const request = useRequestFetch();

/** Tiles are a summary: if they fail to load, the page below still works. */
const key = `kpis-${props.page}`;
defineExpose({ refresh: () => refreshNuxtData(key) });
const { data } = await useAsyncData(key, () =>
  request<Record<string, number>>(`/api/proxy/workspace/kpis/${props.page}`).catch(() => null));
const cards = computed(() => data.value
  ? kpiBuilders[props.page]?.(data.value, { money: formatMoney, number: formatNumber }) ?? [] : []);

</script>
