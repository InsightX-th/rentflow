import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { expect, test } from "vitest";
import { aiCredentials, mailPurpose, unseal } from "../src/common/credentials";
import { startHarness } from "./harness";

test("legacy credentials migrate together and can be rotated without re-entering them", async () => {
  const app = await startHarness();
  const { db } = app;
  const first = randomBytes(32).toString("hex");
  const next = randomBytes(32).toString("hex");
  const migrate = (key: string, previous?: string) => execFileSync(process.execPath, ["dist/prisma/protect-credentials.js"], {
    env: { DATABASE_URL: process.env.TEST_DATABASE_URL, RENTFLOW_ENCRYPTION_KEY: key, RENTFLOW_PREVIOUS_ENCRYPTION_KEY: previous },
    stdio: "pipe", timeout: 10_000,
  });
  const original = { baseUrl: "https://model.example/v1", apiKey: "rf:dummy-ai", headers: [{ name: "X-Test", value: "dummy-header" }] };
  try {
    await db.aiProvider.create({ data: { ...original, name: "Test" } });
    await db.mailSettings.create({ data: { apiKey: "dummy-mail", senderEmail: "qa@example.test", siteUrl: "https://example.test" } });
    migrate(first);
    const before = await db.mailSettings.findFirstOrThrow();
    expect(unseal(before.apiKey, mailPurpose, first)).toBe("dummy-mail");
    migrate(first);
    expect((await db.mailSettings.findFirstOrThrow()).apiKey).toBe(before.apiKey);
    expect(() => migrate(next)).toThrow();
    migrate(next, first);
    const after = await db.mailSettings.findFirstOrThrow();
    expect(unseal(after.apiKey, mailPurpose, next)).toBe("dummy-mail");
    expect(() => unseal(after.apiKey, mailPurpose, first)).toThrow();
    const provider = await db.aiProvider.findFirstOrThrow();
    const saved = { ...provider, headers: provider.headers as unknown as typeof original.headers };
    expect(aiCredentials(saved, (value, purpose) => unseal(value, purpose, next)))
      .toEqual({ apiKey: original.apiKey, headers: original.headers });
  } finally {
    await db.aiProvider.deleteMany();
    await db.mailSettings.deleteMany();
    await app.stop();
  }
});
