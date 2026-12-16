export type ReportFormat = "text" | "money" | "number" | "percent" | "date" | "days";
export interface Report {
  kpis: { label: string; value: number; format: ReportFormat }[];
  chart: { format: ReportFormat; time: boolean; series: string[]; points: { label: string; values: number[] }[] };
  columns: { key: string; label: string; format: ReportFormat }[];
  rows: Record<string, string | number | null>[];
}
