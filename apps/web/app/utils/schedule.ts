import type { OperationRecord } from "~/config/operations";

type Fetcher = (url: string, options: { query: Record<string, string | number | undefined> }) => Promise<unknown>;

/** Every record in the window: the list endpoints answer 100 at a time. */
export const fetchWindow = async (request: Fetcher, path: string, from: string, to: string): Promise<OperationRecord[]> => {
  const all: OperationRecord[] = [];
  for (let page = 1; page <= 20; page++) {
    const rows = await request(`/api/proxy/${path}`, { query: { from, to, page, pageSize: 100 } }) as OperationRecord[];
    all.push(...rows);
    if (rows.length < 100) break;
  }
  return all;
};

/** Form value for a Thai wall-clock time, as DateField wants it. */
export const thaiField = (value: string): string => new Date(Date.parse(value) + 7 * 3_600_000).toISOString().slice(0, 16);

export const shiftDays = (value: string, days: number): string => new Date(Date.parse(value) + days * 86_400_000).toISOString();

/** Ids of records that share a row and overlap in time. `gap` hours must pass between two that only have a start. */
export const clashes = (items: readonly { id: string; rowId: string; startDate: string; endDate: string }[], gap = 0): Set<string> => {
  const found = new Set<string>();
  const sorted = [...items].sort((a, b) => Date.parse(a.startDate) - Date.parse(b.startDate));
  sorted.forEach((item, index) => {
    for (const other of sorted.slice(index + 1)) {
      if (other.rowId !== item.rowId) continue;
      if (Date.parse(other.startDate) < Date.parse(item.endDate) + gap * 3_600_000) [item.id, other.id].forEach((id) => found.add(id));
    }
  });
  return found;
};
