<template>
  <div class="space-y-8">
    <OperationsTable :config="operations.transport!" />
    <OperationsTable :config="operations.vehicles!" embedded />
  </div>
</template>

<script setup lang="ts">
import { operations } from "~/config/operations";

useHead({ title: "วางแผนขนส่ง" });
</script>
