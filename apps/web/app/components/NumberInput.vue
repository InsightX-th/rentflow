<template>
  <UInput :model-value="String(model)" type="number" inputmode="decimal" @update:model-value="update" />
</template>

<script setup lang="ts">
/**
 * UInput turns type="number" values into numbers, while every form here keeps
 * and validates its fields as text. This keeps the model a string throughout.
 */
const model = defineModel<string | number>({ default: "" });
const update = (value: unknown) => {
  model.value = typeof value === "number" && Number.isNaN(value) ? "" : String(value ?? "");
};
</script>
