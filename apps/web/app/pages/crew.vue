<script setup lang="ts">
import { operations } from "~/config/operations";

const config = operations.crew!;
useHead({ title: config.title });
</script>

<template>
  <OperationsTable :config="config" />
</template>
