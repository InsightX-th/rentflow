export type ScheduleLayout = "calendar" | "timeline" | "list";
export type ScheduleRange = "week" | "fortnight" | "month" | "quarter";
export interface ScheduleRow { id: string; label: string; sub?: string; to?: string }
export interface ScheduleGroup { key: string; label: string; tone: string }
export interface ScheduleItem {
  id: string;
  /** The line it sits on in the timeline. */
  rowId: string;
  startDate: string;
  endDate: string;
  /** Short text, for the timeline, where the row already says whose it is. */
  label: string;
  /** Fits a bar that is one narrow day wide. */
  short?: string;
  /** Text that makes sense on its own, for the calendar and the list. */
  full?: string;
  hint: string;
  /** Key of the group that gives it its colour. */
  group: string;
  conflict?: boolean;
  to?: string;
}
export interface ScheduleSource { id: string; label: string; sub?: string }
/** Where something was dropped or clicked. The calendar has no rows, so there `rowId` is missing. */
export interface ScheduleCell { day: string; rowId?: string; sourceId?: string }
export interface ScheduleMove { id: string; days: number; rowId?: string }
export interface SchedulePrefs { layout: ScheduleLayout; range: ScheduleRange; weekends: boolean; emptyRows: boolean; hidden: string[] }
