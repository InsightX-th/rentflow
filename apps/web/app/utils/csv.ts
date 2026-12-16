export const csvCell = (value: unknown): string => {
  const raw = typeof value === "string" || typeof value === "number" || typeof value === "boolean" ? String(value) : "";
  // Keep formula-like text as text when a spreadsheet opens the file.
  const safe = typeof value === "string" && /^[\s\u0000-\u001f]*[=+\-@]|^[\t\r\n]/.test(raw) ? "'" + raw : raw;
  return '"' + safe.replaceAll('"', '""') + '"';
};

export const saveCsv = (filename: string, header: string[], rows: unknown[][]): void => {
  const lines = [header, ...rows].map((row) => row.map(csvCell).join(","));
  const url = URL.createObjectURL(new Blob(["﻿", lines.join("\r\n")], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `${filename}.csv`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
