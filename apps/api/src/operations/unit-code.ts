/** Code 128 (and every handheld scanner) is only dependable with printable ASCII. */
export const SCANNABLE = /^[\x21-\x7E](?:[\x20-\x7E]*[\x21-\x7E])?$/;

/** The one value printed as both the QR code and the barcode of a unit. */
export const unitCode = (unit: { qrCode: string | null; serialNumber: string }): string => unit.qrCode ?? unit.serialNumber;

/** e.g. RF-WM-001-BKK07. Non-ASCII characters in the SKU or warehouse code are dropped. */
export const assetCode = (sku: string, warehouse: string | undefined, sequence: number): string => {
  const clean = (value: string) => value.toUpperCase().replace(/[^A-Z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  return ["RF", clean(sku).slice(0, 60) || "UNIT", `${clean(warehouse ?? "").slice(0, 20)}${String(sequence).padStart(2, "0")}`].join("-");
};
