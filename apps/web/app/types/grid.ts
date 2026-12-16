export interface GridRow { id: string; label: string; sub?: string }
export interface GridBar { id: string; rowId: string; startDate: string; endDate: string; label: string; hint: string; tone: string; conflict?: boolean }
export interface GridSource { id: string; label: string; sub?: string }
/** A bar dropped on another row, `days` later (or earlier) than it was. */
export interface GridMove { id: string; rowId: string; days: number }
