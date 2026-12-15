<template>
  <OperationsTable :config="config" />
</template>

<script setup lang="ts">
import { operations } from "~/config/operations";

const config = operations.suppliers!;
useHead({ title: config.title });
</script>
