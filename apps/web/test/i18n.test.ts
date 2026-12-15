import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "vitest";
import { dictionaries } from "../app/i18n/dictionaries";
import { navigation } from "../app/config/navigation";

const files = readdirSync("app", { recursive: true, encoding: "utf8" }).filter((file) => /\.(vue|ts)$/.test(file));
const used = new Set([
  ...files.flatMap((file) => [...readFileSync(join("app", file), "utf8").matchAll(/\bt\(\s*["']([\w.-]+)["']/g)].map((match) => match[1] ?? "")),
  ...navigation.flatMap((section) => [section.key, ...section.items.map((item) => item.key)]),
]);
const lookup = (dictionary: object, key: string) =>
  key.split(".").reduce<unknown>((value, part) => (value as Record<string, unknown> | undefined)?.[part], dictionary);

/** A missing key is shown to users as raw text such as "common.logout". */
test.each(Object.keys(dictionaries) as (keyof typeof dictionaries)[])("every text key exists in %s", (locale) => {
  expect(used.size).toBeGreaterThan(100);
  expect([...used].filter((key) => typeof lookup(dictionaries[locale], key) !== "string")).toEqual([]);
});

/** An unknown icon renders as an empty gap. */
test("every icon exists in the installed set", () => {
  const { icons, aliases = {} } = JSON.parse(readFileSync("node_modules/@iconify-json/solar/icons.json", "utf8")) as { icons: object; aliases?: object };
  const names = new Set(files.flatMap((file) =>
    [...readFileSync(join("app", file), "utf8").matchAll(/solar:([a-z0-9-]+)/g)].map((match) => match[1] ?? "")));
  navigation.forEach((section) => section.items.forEach((item) => names.add(item.icon.replace("solar:", ""))));
  expect([...names].filter((name) => name && !(name in icons) && !(name in aliases))).toEqual([]);
});
