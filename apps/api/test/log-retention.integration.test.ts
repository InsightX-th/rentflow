import { afterAll, beforeAll, expect, test } from "vitest";
import { startHarness, type Harness } from "./harness";

let app: Harness;
beforeAll(async () => { app = await startHarness(); });
afterAll(() => app?.stop());

test("old activity and sign-ins go only when the owner sets a limit", async () => {
  const userId = app.ids.get("OWNER") ?? "";
  const ago = (days: number) => new Date(Date.now() - days * 86_400_000);
  for (const days of [100, 10]) {
    await app.db.activityLog.create({ data: { userId, action: "CREATE", entity: "tasks", entityId: `age-${days}`, createdAt: ago(days) } });
    await app.db.signIn.create({ data: { userId, success: true, model: `age-${days}`, createdAt: ago(days) } });
  }
  const left = async () => [
    (await app.db.activityLog.findMany({ where: { entityId: { startsWith: "age-" } } })).map((row) => row.entityId).sort(),
    (await app.db.signIn.findMany({ where: { model: { startsWith: "age-" } } })).map((row) => row.model).sort(),
  ];

  expect(await app.call("company/logs")).toEqual({ days: null });
  expect(await app.call("company/logs/expired?days=90")).toEqual({ count: 2 });
  await app.call("company/logs", "OWNER", "PUT", { days: null });
  expect(await left()).toEqual([["age-10", "age-100"], ["age-10", "age-100"]]);

  for (const days of [0, -1, 1.5, 3651, "90"]) await app.call("company/logs", "OWNER", "PUT", { days }, 400);
  await app.call("company/logs", "OWNER", "PUT", {}, 400);
  await app.call("company/logs/expired?days=abc", "OWNER", "GET", undefined, 400);
  await app.call("company/logs", "PROJECT_MANAGER", "PUT", { days: 1 }, 403);
  expect(await left()).toEqual([["age-10", "age-100"], ["age-10", "age-100"]]);

  expect(await app.call("company/logs", "OWNER", "PUT", { days: 90 })).toEqual({ days: 90 });
  expect(await left()).toEqual([["age-10"], ["age-10"]]);
  // The change itself stays on record.
  expect(await app.db.activityLog.count({ where: { entity: "log_retention", userId } })).toBe(2);
});
