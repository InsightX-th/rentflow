import { existsSync } from "node:fs";
import { loadEnvFile } from "node:process";
import { defineConfig } from "vitest/config";

// The test database sits on the same server as DATABASE_URL but never is that database.
if (!process.env.TEST_DATABASE_URL) {
  const file = [".env", "../.env"].find((path) => existsSync(path));
  if (file) loadEnvFile(file);
  if (process.env.DATABASE_URL) {
    const url = new URL(process.env.DATABASE_URL);
    url.pathname = "/rentflow_workflow_test";
    process.env.TEST_DATABASE_URL = url.href;
  }
}

const database = { globalSetup: "test/global-setup.ts", fileParallelism: false, hookTimeout: 60_000 };

export default defineConfig({
  test: {
    projects: [
      { test: { name: "unit", include: ["test/*.unit.test.ts"] } },
      // Runs the built API (and web app) against the disposable database.
      { test: { ...database, name: "integration", include: ["test/*.integration.test.ts"], testTimeout: 60_000 } },
      // Same, through a real browser.
      { test: { ...database, name: "e2e", include: ["test/*.e2e.test.ts"], testTimeout: 120_000 } },
    ],
  },
});
