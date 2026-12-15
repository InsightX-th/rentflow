import jsQR from "jsqr";
import { expect, test } from "vitest";
import { codeSymbols, isScannable, unitCode } from "../app/utils/unit-code";

/** Paints bwip-js output to pixels: bars are stroked lines, QR modules are even-odd filled polygons. */
const rasterize = (svg: string) => {
  const [, width = 0, height = 0] = (/viewBox="0 0 (\d+) (\d+)"/.exec(svg) ?? []).map(Number);
  const margin = 20;
  const columns = width + margin * 2;
  const rows = height + margin * 2;
  const pixels = new Uint8ClampedArray(columns * rows * 4).fill(255);
  for (const path of svg.matchAll(/<path ([^>]*)>/g)) {
    const attributes = path[1] ?? "";
    if (attributes.includes("evenodd")) {
      const polygons = [...attributes.matchAll(/M([^Z]+)Z/g)].map((match) =>
        (match[1] ?? "").split("L").map((point) => point.split(" ").map(Number)));
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          // Cast a ray to the left and count the vertical edges it crosses.
          const crossings = polygons.reduce((count, points) => count + points.filter(([x1 = 0, y1 = 0], index) => {
            const [x2 = 0, y2 = 0] = points[(index + 1) % points.length] ?? [];
            return x1 === x2 && x1 <= x && Math.min(y1, y2) <= y && y < Math.max(y1, y2);
          }).length, 0);
          if (crossings % 2) pixels.fill(0, ((y + margin) * columns + x + margin) * 4, ((y + margin) * columns + x + margin) * 4 + 3);
        }
      }
      continue;
    }
    const stroke = Number(/stroke-width="([\d.]+)"/.exec(attributes)?.[1] ?? 0);
    for (const line of attributes.matchAll(/M([\d.]+) ([\d.]+)L([\d.]+) ([\d.]+)/g)) {
      const [x1 = 0, y1 = 0, x2 = 0, y2 = 0] = line.slice(1).map(Number);
      const [dx, dy] = x1 === x2 ? [stroke / 2, 0] : [0, stroke / 2];
      for (let y = Math.round(Math.min(y1, y2) - dy); y < Math.round(Math.max(y1, y2) + dy); y++) {
        for (let x = Math.round(Math.min(x1, x2) - dx); x < Math.round(Math.max(x1, x2) + dx); x++) {
          pixels.fill(0, ((y + margin) * columns + x + margin) * 4, ((y + margin) * columns + x + margin) * 4 + 3);
        }
      }
    }
  }
  return { pixels, columns, rows };
};

/** Reads a Code 128 symbol back, independently of the library that drew it. */
const readCode128 = ({ pixels, columns, rows }: ReturnType<typeof rasterize>, patterns: string[]) => {
  const row = Math.floor(rows / 2);
  const runs: number[] = [];
  let previous = 255;
  for (let x = 0; x < columns; x++) {
    const value = pixels[(row * columns + x) * 4] ?? 255;
    if (value !== previous || !runs.length) runs.push(0);
    runs[runs.length - 1] = (runs.at(-1) ?? 0) + 1;
    previous = value;
  }
  const bars = runs.slice(1, -1);
  const unit = Math.min(...bars);
  const codes: number[] = [];
  for (let index = 0; index + 7 < bars.length; index += 6) {
    codes.push(patterns.indexOf(bars.slice(index, index + 6).map((bar) => Math.round(bar / unit)).join("")));
  }
  const data = codes.slice(1, -1);
  expect(codes.at(-1)).toBe(((codes[0] ?? 0) + data.reduce((sum, code, index) => sum + code * (index + 1), 0)) % 103);
  let set = { 103: "A", 104: "B", 105: "C" }[codes[0] ?? 0];
  return data.map((code) => {
    if (set === "C" && code < 100) return String(code).padStart(2, "0");
    if (code === 99) { set = "C"; return ""; }
    if (code === 100) { set = "B"; return ""; }
    if (code === 101) { set = "A"; return ""; }
    return String.fromCharCode(code + 32);
  }).join("");
};

// ISO/IEC 15417 bar and space widths for symbol values 0-105.
const PATTERNS = ("212222 222122 222221 121223 121322 131222 122213 122312 132212 221213 221312 231212 112232 122132 122231 113222 123122 123221 223211 221132 "
  + "221231 213212 223112 312131 311222 321122 321221 312212 322112 322211 212123 212321 232121 111323 131123 131321 112313 132113 132311 211313 "
  + "231113 231311 112133 112331 132131 113123 113321 133121 313121 211331 231131 213113 213311 213131 311123 311321 331121 312113 312311 332111 "
  + "314111 221411 431111 111224 111422 121124 121421 141122 141221 112214 112412 122114 122411 142112 142211 241211 221114 413111 241112 134111 "
  + "111242 121142 121241 114212 124112 124211 411212 421112 421211 212141 214121 412121 111143 111341 131141 114113 114311 411113 411311 113141 "
  + "114131 311141 411131 211412 211214 211232").split(" ");

test.each(["RF-WM-001-BKK01", "DEMO-SHUAD2SM362994", "a b/c_9"])("QR and barcode of %s both read back as that text", (code) => {
  const { qr, barcode } = codeSymbols(code);
  const image = rasterize(qr);
  expect(jsQR(image.pixels, image.columns, image.rows)?.data).toBe(code);
  expect(readCode128(rasterize(barcode), PATTERNS)).toBe(code);
});

test("the generated code wins over the serial number, and Thai is not scannable", () => {
  expect(unitCode({ qrCode: "RF-1", serialNumber: "SN-1" })).toBe("RF-1");
  expect(unitCode({ qrCode: null, serialNumber: "SN-1" })).toBe("SN-1");
  expect(isScannable("ไมค์ 1")).toBe(false);
});
