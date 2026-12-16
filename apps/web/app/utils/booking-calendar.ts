import type { ScheduleGroup, ScheduleRange } from "~/types/schedule";

export interface CalendarBooking {
  id: string; code: string; name: string; venue: string | null; province: string | null; startDate: string; endDate: string;
  status: string; quantity?: number | null;
}

const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok", year: "numeric", month: "2-digit", day: "2-digit" });
/** Calendar day in Thailand, whatever the zone of the server or browser. */
export const dayKey = (date: Date | string): string => parts.format(typeof date === "string" ? new Date(date) : date);
/** Noon UTC of that day: safe for adding days and for formatting in any zone. */
export const dayFrom = (key: string): Date => new Date(`${key}T12:00:00Z`);
export const addDays = (key: string, count: number): string => new Date(dayFrom(key).getTime() + count * 86_400_000).toISOString().slice(0, 10);
export const daySpan = (from: string, to: string): number => Math.round((dayFrom(to).getTime() - dayFrom(from).getTime()) / 86_400_000);

const day = new Intl.DateTimeFormat("th-TH", { day: "numeric", month: "short", timeZone: "Asia/Bangkok" });
const time = new Intl.DateTimeFormat("th-TH", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Bangkok" });
export const bookingPeriod = ({ startDate, endDate }: Pick<CalendarBooking, "startDate" | "endDate">): string => {
  const [start, end] = [new Date(startDate), new Date(endDate)];
  return dayKey(start) === dayKey(end)
    ? `${day.format(start)} · ${time.format(start)}–${time.format(end)} น.`
    : `${day.format(start)} – ${day.format(end)}`;
};

/** Calendar colours: the ten stages fall into five groups people can tell apart. */
export const bookingGroups: (ScheduleGroup & { statuses: string[] })[] = [
  { key: "pending", label: "รอยืนยัน", tone: "bg-warning text-[#2b2800]", statuses: ["INQUIRY", "DRAFT", "QUOTED"] },
  { key: "confirmed", label: "ยืนยันแล้ว / เตรียมของ", tone: "bg-primary text-white", statuses: ["CONFIRMED", "PREPARING"] },
  { key: "out", label: "ออกงานอยู่", tone: "bg-[#7a24a3] text-white", statuses: ["DISPATCHED", "ON_SITE"] },
  { key: "done", label: "คืนแล้ว / เสร็จสิ้น", tone: "bg-[#00793f] text-white", statuses: ["RETURNED", "INVOICED", "COMPLETED"] },
  { key: "cancelled", label: "ยกเลิก", tone: "bg-accented text-toned", statuses: ["CANCELLED"] },
];
export const bookingGroup = (status: string): string => bookingGroups.find(({ statuses }) => statuses.includes(status))?.key ?? "pending";

type Period = Pick<CalendarBooking, "startDate" | "endDate">;
export interface WeekBar<T = CalendarBooking> { booking: T; from: number; span: number; lane: number; starts: boolean; ends: boolean }
export interface WeekLayout<T = CalendarBooking> { days: string[]; bars: WeekBar<T>[]; more: { key: string; column: number; count: number }[] }

/** Stacks the jobs of one week so none overlap; whatever does not fit becomes "+n" on its days. */
export const layoutWeek = <T extends Period>(days: string[], bookings: T[], maxLanes: number): WeekLayout<T> => {
  const [first = "", last = ""] = [days[0], days.at(-1)];
  const lanes: number[] = [];
  const overflow = new Map<number, number>();
  const bars = bookings
    .map((booking) => ({ booking, start: dayKey(booking.startDate), end: dayKey(booking.endDate) }))
    .filter(({ start, end }) => start <= last && end >= first)
    .sort((a, b) => a.start.localeCompare(b.start) || b.end.localeCompare(a.end))
    .flatMap(({ booking, start, end }): WeekBar<T>[] => {
      // Looked up rather than counted: weekends may be left out of `days`.
      const from = days.findIndex((day) => day >= start);
      const to = days.findLastIndex((day) => day <= end);
      if (from < 0 || to < from) return [];
      const free = lanes.findIndex((busyUntil) => busyUntil < from);
      const lane = free < 0 ? lanes.length : free;
      if (lane >= maxLanes) {
        for (let column = from; column <= to; column++) overflow.set(column, (overflow.get(column) ?? 0) + 1);
        return [];
      }
      lanes[lane] = to;
      return [{ booking, from, span: to - from + 1, lane, starts: start >= first, ends: end <= last }];
    });
  return { days, bars, more: [...overflow].map(([column, count]) => ({ key: days[column] ?? "", column, count })) };
};

/** Full weeks, Sunday first, covering both days. */
export const weeksBetween = (from: string, to: string): string[][] => {
  const start = addDays(from, -dayFrom(from).getUTCDay());
  const count = Math.floor(daySpan(start, to) / 7) + 1;
  return Array.from({ length: count }, (_, week) => Array.from({ length: 7 }, (_day, index) => addDays(start, week * 7 + index)));
};

export interface StockBooking { qty: number; startDate: string; endDate: string; status: string; project?: { name: string } | null }
export interface StockSpan { from: number; days: number; free: number; bookings: StockBooking[] }

/** Runs of consecutive days with the same bookings. Days with nothing booked are left out. */
export const stockSpans = (days: string[], capacity: number, bookings: StockBooking[]): StockSpan[] => {
  const today = dayKey(new Date());
  const spans: StockSpan[] = [];
  let previous = "";
  days.forEach((day, index) => {
    const active = bookings.map((booking, id) => ({ booking, id })).filter(({ booking }) => {
      // Equipment that should be back but is not stays unavailable until it is returned.
      const late = booking.status === "OUT" && dayKey(booking.endDate) < today;
      return dayKey(booking.startDate) <= day && (late || dayKey(booking.endDate) >= day);
    });
    const key = active.map(({ id }) => id).join();
    const current = spans.at(-1);
    if (key && key === previous && current) current.days++;
    else if (key) spans.push({ from: index, days: 1, free: capacity - active.reduce((sum, { booking }) => sum + booking.qty, 0), bookings: active.map(({ booking }) => booking) });
    previous = key;
  });
  return spans;
};

/** Days shown for a range. Weeks start on the chosen day; months and quarters on the first of the month. */
export const rangeDays = (range: ScheduleRange, anchor: string): string[] => {
  const months = range === "month" ? 1 : range === "quarter" ? 3 : 0;
  const first = months ? `${anchor.slice(0, 7)}-01` : anchor;
  const count = months ? daySpan(first, shiftMonths(first, months)) : range === "week" ? 7 : 14;
  return Array.from({ length: count }, (_, index) => addDays(first, index));
};
/** First day of the month `count` months away. */
export const shiftMonths = (day: string, count: number): string => {
  const [year = 0, month = 1] = day.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1 + count, 1)).toISOString().slice(0, 10);
};
export const shiftRange = (range: ScheduleRange, anchor: string, direction: 1 | -1): string =>
  range === "week" ? addDays(anchor, 7 * direction) : range === "fortnight" ? addDays(anchor, 14 * direction)
    : shiftMonths(anchor, (range === "quarter" ? 3 : 1) * direction);
export const isWeekend = (key: string): boolean => [0, 6].includes(dayFrom(key).getUTCDay());
