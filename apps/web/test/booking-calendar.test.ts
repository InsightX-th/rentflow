import { expect, test } from "vitest";
import { addDays, type CalendarBooking, dayKey, layoutWeek, stockSpans, weeksBetween } from "../app/utils/booking-calendar";

const job = (id: string, startDate: string, endDate: string): CalendarBooking =>
  ({ id, code: id, name: id, venue: null, province: null, status: "CONFIRMED", startDate, endDate });

test("days follow Thai time, not UTC", () => {
  expect(dayKey("2026-12-15T18:00:00Z")).toBe("2026-12-16");
  expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
});

test("weeks start on Sunday and cover both ends", () => {
  const weeks = weeksBetween("2026-12-15", "2026-12-28");
  expect(weeks.map((week) => week[0])).toEqual(["2026-12-13", "2026-12-20", "2026-12-27"]);
  expect(weeks.every((week) => week.length === 7)).toBe(true);
});

test("overlapping jobs get their own lane, lanes are reused, the rest is counted", () => {
  const [week = []] = weeksBetween("2026-12-13", "2026-12-19");
  const { bars, more } = layoutWeek(week, [
    job("a", "2026-12-10T02:00:00Z", "2026-12-14T02:00:00Z"), job("b", "2026-12-14T02:00:00Z", "2026-12-15T02:00:00Z"),
    job("c", "2026-12-15T02:00:00Z", "2026-12-25T02:00:00Z"), job("d", "2026-12-15T02:00:00Z", "2026-12-15T05:00:00Z"),
    job("e", "2026-12-21T02:00:00Z", "2026-12-22T02:00:00Z"),
  ], 2);
  expect(bars.map(({ booking, from, span, lane, starts, ends }) => [booking.id, from, span, lane, starts, ends])).toEqual([
    ["a", 0, 2, 0, false, true], ["b", 1, 2, 1, true, true], ["c", 2, 5, 0, true, false],
  ]);
  expect(more).toEqual([{ key: "2026-12-15", column: 2, count: 1 }]);
});

test("stock spans merge equal days and show shortages", () => {
  const today = dayKey(new Date());
  const days = Array.from({ length: 6 }, (_, index) => addDays(today, index));
  const at = (offset: number) => `${addDays(today, offset)}T05:00:00Z`;
  const spans = stockSpans(days, 10, [
    { qty: 4, status: "RESERVED", startDate: at(1), endDate: at(3) }, { qty: 8, status: "RESERVED", startDate: at(3), endDate: at(4) },
  ]);
  expect(spans.map(({ from, days: length, free }) => [from, length, free])).toEqual([[1, 2, 6], [3, 1, -2], [4, 1, 2]]);
  expect(stockSpans(days, 10, [{ qty: 4, status: "OUT", startDate: at(-9), endDate: at(-5) }])).toMatchObject([{ from: 0, days: 6, free: 6 }]);
});
