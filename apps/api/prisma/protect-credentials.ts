import { PrismaClient } from "@prisma/client";
import { aiCredentials, mailPurpose, seal, unseal } from "../src/common/credentials";

// Run offline with application writers stopped. Only this command accepts legacy values.
const db = new PrismaClient();
const previous = process.env.RENTFLOW_PREVIOUS_ENCRYPTION_KEY;
const protect = (value: string, purpose: string) => {
  if (!/^rf:v\d+:/.test(value)) return seal(value, purpose);
  try {
    unseal(value, purpose);
    return value;
  } catch (error) {
    if (!previous) throw error;
    return seal(unseal(value, purpose, previous), purpose);
  }
};

const migrate = async () => {
  if (!/^[0-9a-f]{64}$/i.test(process.env.RENTFLOW_ENCRYPTION_KEY ?? "")) {
    throw new Error("Missing or invalid encryption key");
  }
  await db.$transaction(async (tx) => {
    const provider = await tx.aiProvider.findUnique({ where: { id: "default" } });
    if (provider) {
      if (!Array.isArray(provider.headers)) throw new Error("Invalid headers");
      const headers = provider.headers.map((entry) => {
        if (!entry || typeof entry !== "object" || Array.isArray(entry) ||
            typeof entry.name !== "string" || typeof entry.value !== "string") throw new Error("Invalid header");
        return { name: entry.name, value: entry.value };
      });
      const data = aiCredentials({ ...provider, headers }, protect);
      await tx.aiProvider.update({ where: { id: provider.id, updatedAt: provider.updatedAt }, data });
    }
    const mail = await tx.mailSettings.findUnique({ where: { id: "default" } });
    if (mail) {
      await tx.mailSettings.update({
        where: { id: mail.id, updatedAt: mail.updatedAt },
        data: { apiKey: protect(mail.apiKey, mailPurpose) },
      });
    }
  });
};

migrate().then(() => console.log("Service credentials protected.")).catch(() => {
  console.error("Credential migration failed. Check the database, key configuration and stored values.");
  process.exitCode = 1;
}).finally(() => db.$disconnect());
