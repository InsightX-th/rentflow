<template>
  <!-- Always black on white, in dark mode too: scanners need the contrast. -->
  <div class="unit-label">
    <template v-if="symbols">
      <div class="unit-label-qr" role="img" :aria-label="`QR ${code}`" v-html="symbols.qr" />
      <div class="unit-label-text">
        <p v-if="company" class="truncate text-[6.5pt] leading-tight">{{ company }}</p>
        <p class="line-clamp-2 text-[8.5pt] font-bold leading-tight">{{ unit.equipment.name }}</p>
        <p class="truncate text-[7pt] leading-tight">{{ unit.equipment.sku }}</p>
        <p class="truncate text-[6.5pt] leading-tight">S/N {{ unit.serialNumber }}</p>
      </div>
      <div class="unit-label-bar" role="img" :aria-label="`บาร์โค้ด ${code}`" v-html="symbols.barcode" />
      <p class="unit-label-code">{{ code }}</p>
    </template>
    <p v-else class="col-span-2 self-center text-center text-xs">{{ unit.serialNumber }}<br>ต้องสร้างรหัสก่อนพิมพ์</p>
  </div>
</template>

<script setup lang="ts">
const props = defineProps<{
  unit: CodedUnit & { equipment: { name: string; sku: string } };
  company?: string;
}>();

const code = computed(() => unitCode(props.unit));
const symbols = computed(() => isScannable(code.value) ? codeSymbols(code.value) : null);
</script>

<style scoped>
.unit-label {
  display: grid;
  grid-template: 18mm 8mm 3.4mm / 18mm minmax(0, 1fr);
  gap: 0.8mm 2mm;
  width: 70mm;
  height: 36mm;
  padding: 2.4mm 3mm;
  overflow: hidden;
  color: black;
  background: white;
  break-inside: avoid;
}
.unit-label-qr :deep(svg) { width: 18mm; height: 18mm; }
.unit-label-text { min-width: 0; display: flex; flex-direction: column; gap: 0.6mm; }
.unit-label-bar, .unit-label-code { grid-column: 1 / -1; }
.unit-label-bar :deep(svg) { display: block; margin: 0 auto; max-width: 100%; height: 8mm; }
.unit-label-code { font: 600 7.5pt/3.4mm var(--font-mono); text-align: center; letter-spacing: 0.04em; }
</style>
