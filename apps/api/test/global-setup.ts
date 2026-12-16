import { execFileSync } from "node:child_process";
import { PrismaClient } from "@prisma/client";

/** Starts every run from an empty, migrated database. Only ever touches rentflow_workflow_test. */
export default async () => {
  const url = new URL(process.env.TEST_DATABASE_URL ?? "");
  if (!["127.0.0.1", "localhost"].includes(url.hostname) || url.pathname !== "/rentflow_workflow_test") throw new Error("Refusing to reset this database");
  const admin = new URL(url.href);
  admin.pathname = "/postgres";
  const db = new PrismaClient({ datasourceUrl: admin.href });
  try {
    await db.$executeRawUnsafe("DROP DATABASE IF EXISTS rentflow_workflow_test WITH (FORCE)");
    await db.$executeRawUnsafe("CREATE DATABASE rentflow_workflow_test");
  } finally {
    await db.$disconnect();
  }
  execFileSync("pnpm", ["exec", "prisma", "migrate", "deploy"], { env: { ...process.env, DATABASE_URL: url.href }, stdio: "pipe" });
};
