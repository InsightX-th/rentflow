import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    projects: [
      { test: { name: "unit", include: ["test/*.unit.test.ts"] } },
      {
        // Runs the built API against the disposable database rentflow_workflow_test.
        test: { name: "integration", include: ["test/*.integration.test.ts"], fileParallelism: false, testTimeout: 60_000, hookTimeout: 60_000 },
      },
    ],
  },
});
