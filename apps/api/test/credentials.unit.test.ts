import { randomBytes } from "node:crypto";
import { expect, test } from "vitest";
import { aiCredentials, mailPurpose, seal, unseal } from "../src/common/credentials";

const key = randomBytes(32).toString("hex");

test("stored credentials are randomized and authenticated for the right field", () => {
  const first = seal("dummy", mailPurpose, key);
  expect(first).not.toBe(seal("dummy", mailPurpose, key));
  expect(unseal(first, mailPurpose, key)).toBe("dummy");
  expect(() => unseal(first, "another field", key)).toThrow();
  expect(() => unseal(first, mailPurpose, randomBytes(32).toString("hex"))).toThrow();
  const changed = first.slice(0, 12) + (first[12] === "0" ? "1" : "0") + first.slice(13);
  expect(() => unseal(changed, mailPurpose, key)).toThrow();
});

test("missing keys, plain text and incomplete envelopes are refused", () => {
  expect(seal("", mailPurpose, "")).toBe("");
  for (const invalid of ["", "123", "z".repeat(64)]) {
    expect(() => seal("dummy", mailPurpose, invalid)).toThrow();
  }
  for (const value of ["dummy", "rf:v1:", "rf:v2:anything"]) {
    expect(() => unseal(value, mailPurpose, key)).toThrow();
  }
});

test("the AI key and each header are tied to their origin and name", () => {
  const connection = { baseUrl: "https://model.example/v1", apiKey: "dummy", headers: [{ name: "X-Team", value: "one" }] };
  const saved = aiCredentials(connection, (value, purpose) => seal(value, purpose, key));
  const read = (value: string, purpose: string) => unseal(value, purpose, key);
  const stored = { ...connection, ...saved };
  expect(aiCredentials(stored, read)).toEqual({ apiKey: connection.apiKey, headers: connection.headers });
  expect(() => aiCredentials({ ...stored, baseUrl: "https://other.example" }, read)).toThrow();
  expect(() => aiCredentials({ ...stored, headers: [{ name: "Other", value: saved.headers[0].value }] }, read)).toThrow();
});
