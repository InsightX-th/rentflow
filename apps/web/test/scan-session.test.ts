import { expect, test } from "vitest";
import { placeScan, type ScanBooking, type ScanUnit } from "../app/utils/scan-session";

const unit = (id: string, change: Partial<ScanUnit> = {}): ScanUnit =>
  ({ id, serialNumber: id, qrCode: null, status: "AVAILABLE", equipment: { id: "mic", name: "Mic" }, warehouse: { id: "bkk", name: "บางนา" }, ...change });
const booking = (id: string, qty: number, out: string[] = []): ScanBooking =>
  ({ id, qty, equipmentId: "mic", equipment: { name: "Mic", sku: "M" }, units: out.map((unitId) => ({ unitId, returnedAt: null, unit: { serialNumber: unitId } })) });
const scanned = (...ids: string[]) => ({ units: ids.map((id) => ({ id, code: id })), counted: 0 });

test("check-out fills one booking, then the next, then refuses", () => {
  const bookings = [booking("a", 1), booking("b", 1)];
  expect(placeScan(unit("1"), bookings, {}, "OUT", "bkk")).toEqual({ bookingId: "a" });
  expect(placeScan(unit("2"), bookings, { a: scanned("1") }, "OUT", "bkk")).toEqual({ bookingId: "b" });
  expect(placeScan(unit("3"), bookings, { a: scanned("1"), b: scanned("2") }, "OUT", "bkk")).toEqual({ error: "ครบจำนวนที่จองแล้ว" });
});

test("wrong pieces are refused with the reason", () => {
  const reason = (change: Partial<ScanUnit>) => placeScan(unit("1", change), [booking("a", 5)], {}, "OUT", "bkk");
  expect(reason({ equipment: { id: "lamp", name: "Lamp" } })).toEqual({ error: "งานนี้ไม่ได้จองอุปกรณ์รุ่นนี้" });
  expect(reason({ status: "OUT" })).toEqual({ error: "ชิ้นนี้ออกงานอยู่" });
  expect(reason({ warehouse: { id: "pty", name: "พัทยา" } })).toEqual({ error: "ชิ้นนี้อยู่ที่พัทยา" });
  expect(placeScan(unit("1"), [booking("a", 5)], { a: scanned("1") }, "OUT", "bkk")).toEqual({ error: "สแกนชิ้นนี้ไปแล้ว" });
});

test("a return goes to the booking the unit left with", () => {
  const bookings = [booking("a", 1, ["1"]), booking("b", 1, ["2"])];
  expect(placeScan(unit("2", { status: "OUT" }), bookings, {}, "IN", "")).toEqual({ bookingId: "b" });
  expect(placeScan(unit("9", { status: "OUT" }), bookings, {}, "IN", "")).toEqual({ error: "ชิ้นนี้ไม่ได้เบิกไปกับงานนี้" });
});
