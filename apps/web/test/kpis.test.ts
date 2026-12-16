import { expect, test } from "vitest";
import { kpiBuilders } from "../app/config/kpis";

test("tiles on a page never share a colour, whether the numbers are zero or not", () => {
  const format = { money: String, number: String };
  const values = (value: number) => new Proxy<Record<string, number>>({}, { get: () => value });
  for (const [page, build] of Object.entries(kpiBuilders)) {
    const [empty, busy] = [0, 5].map((value) => build(values(value), format).map((card) => card.tone));
    expect(empty, page).toEqual(busy);
    expect(new Set(empty).size, page).toBe(empty?.length);
  }
});
