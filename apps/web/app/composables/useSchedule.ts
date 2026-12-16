import type { ScheduleGroup, ScheduleLayout, SchedulePrefs, ScheduleRange } from "~/types/schedule";

export const scheduleRanges: { label: string; value: ScheduleRange }[] = [
  { label: "สัปดาห์", value: "week" }, { label: "2 สัปดาห์", value: "fortnight" }, { label: "เดือน", value: "month" }, { label: "ไตรมาส", value: "quarter" },
];
export const scheduleLayouts: { label: string; value: ScheduleLayout; icon: string }[] = [
  { label: "ปฏิทิน", value: "calendar", icon: "solar:calendar-linear" }, { label: "ไทม์ไลน์", value: "timeline", icon: "solar:sort-by-time-linear" },
  { label: "รายวัน", value: "list", icon: "solar:list-linear" },
];
/** A cookie is whatever the browser sends, so anything unknown falls back to the default. */
const known = <T extends string>(value: unknown, options: readonly { value: T }[], fallback: T): T => options.find((option) => option.value === value)?.value ?? fallback;

/** What a schedule shows and the days its page has to load. Choices are remembered per `name`. */
export const useSchedule = (name: string, groups: readonly ScheduleGroup[], defaults: Partial<SchedulePrefs> = {}) => {
  const today = dayKey(new Date());
  const base: SchedulePrefs = { layout: "calendar", range: "month", weekends: true, emptyRows: true, hidden: [], ...defaults };
  const cookie = useCookie<Partial<SchedulePrefs> | null>(`rentflow_view_${name}`, { default: () => null, sameSite: "lax", maxAge: 31_536_000 });
  const saved = cookie.value && typeof cookie.value === "object" ? cookie.value : {};
  const prefs = reactive<SchedulePrefs>({
    layout: known(saved.layout, scheduleLayouts, base.layout), range: known(saved.range, scheduleRanges, base.range),
    weekends: typeof saved.weekends === "boolean" ? saved.weekends : base.weekends,
    emptyRows: typeof saved.emptyRows === "boolean" ? saved.emptyRows : base.emptyRows,
    hidden: Array.isArray(saved.hidden) ? saved.hidden.filter((key) => groups.some((group) => group.key === key)) : [...base.hidden],
  });
  watch(prefs, (value) => { cookie.value = { ...value }; });

  const anchor = ref(today);
  const days = computed(() => rangeDays(prefs.range, anchor.value));
  // The wall calendar fills its first and last week, so those days are loaded too.
  const shown = computed(() => prefs.layout === "calendar" ? weeksBetween(days.value[0] ?? today, days.value.at(-1) ?? today).flat() : days.value);
  const from = computed(() => shown.value[0] ?? today);
  const to = computed(() => shown.value.at(-1) ?? today);
  return { base, prefs, anchor, days, shown, from, to };
};
export type Schedule = ReturnType<typeof useSchedule>;
