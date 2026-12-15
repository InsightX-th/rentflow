import { code128, drawingSVG, qrcode } from "bwip-js/browser";

export interface CodedUnit { qrCode: string | null; serialNumber: string }

/** The single value behind both symbols; the scanner looks up either field. */
export const unitCode = (unit: CodedUnit): string => unit.qrCode ?? unit.serialNumber;

/** Code 128 cannot hold Thai, so such a unit needs a generated code first. */
export const isScannable = (code: string): boolean => /^[\x21-\x7E](?:[\x20-\x7E]*[\x21-\x7E])?$/.test(code);

/** Both symbols are drawn from the same string, so they can never disagree. */
export const codeSymbols = (code: string): { qr: string; barcode: string } => ({
  qr: qrcode({ bcid: "qrcode", text: code }, drawingSVG()),
  barcode: code128({ bcid: "code128", text: code, height: 10 }, drawingSVG()),
});
