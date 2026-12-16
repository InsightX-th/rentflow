export type ScanDirection = "OUT" | "IN";
export interface ScanUnit { id: string; serialNumber: string; qrCode: string | null; status: string; equipment: { id: string; name: string }; warehouse: { id: string; name: string } | null }
export interface ScanBooking {
  id: string; qty: number; equipmentId: string; equipment: { name: string; sku: string };
  units: { unitId: string; returnedAt: string | null; unit: { serialNumber: string } }[];
}
/** Progress on one booking: units read by code, plus pieces counted by hand. */
export interface ScanLine { units: { id: string; code: string }[]; counted: number }
export type ScanLines = Record<string, ScanLine>;

export const lineTotal = (line: ScanLine | undefined): number => line ? line.units.length + line.counted : 0;

/** Decides which booking a scanned unit belongs to, or why it is refused. */
export const placeScan = (
  unit: ScanUnit, bookings: ScanBooking[], lines: ScanLines, direction: ScanDirection, warehouseId: string,
): { bookingId: string } | { error: string } => {
  if (Object.values(lines).some((line) => line.units.some(({ id }) => id === unit.id))) return { error: "สแกนชิ้นนี้ไปแล้ว" };
  if (direction === "IN") {
    const booking = bookings.find((row) => row.units.some((link) => link.unitId === unit.id && !link.returnedAt));
    return booking ? { bookingId: booking.id } : { error: "ชิ้นนี้ไม่ได้เบิกไปกับงานนี้" };
  }
  const wanted = bookings.filter((row) => row.equipmentId === unit.equipment.id);
  if (!wanted.length) return { error: "งานนี้ไม่ได้จองอุปกรณ์รุ่นนี้" };
  if (unit.status === "OUT") return { error: "ชิ้นนี้ออกงานอยู่" };
  if (unit.status === "MAINTENANCE" || unit.status === "RETIRED") return { error: "ชิ้นนี้ซ่อมอยู่หรือปลดระวางแล้ว" };
  if (unit.warehouse?.id !== warehouseId) return { error: `ชิ้นนี้อยู่ที่${unit.warehouse?.name ?? "คลังที่ไม่ได้ระบุ"}` };
  const booking = wanted.find((row) => lineTotal(lines[row.id]) < row.qty);
  return booking ? { bookingId: booking.id } : { error: "ครบจำนวนที่จองแล้ว" };
};
