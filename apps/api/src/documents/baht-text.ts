const digits = ["", "หนึ่ง", "สอง", "สาม", "สี่", "ห้า", "หก", "เจ็ด", "แปด", "เก้า"];
const places = ["", "สิบ", "ร้อย", "พัน", "หมื่น", "แสน"];

/** Reads up to six digits. `hasHigher` makes a trailing 1 read เอ็ด, as in 1,000,001. */
const readGroup = (group: string, hasHigher: boolean): string =>
  [...group].map((char, index) => {
    const digit = Number(char);
    const place = group.length - index - 1;
    if (!digit) return "";
    if (place === 0 && digit === 1 && (hasHigher || Number(group) > 1)) return "เอ็ด";
    if (place === 1 && digit === 1) return "สิบ";
    if (place === 1 && digit === 2) return "ยี่สิบ";
    return digits[digit] + places[place];
  }).join("");

const readInteger = (value: string): string => {
  if (value.length <= 6) return readGroup(value, false);
  const higher = readInteger(value.slice(0, -6));
  return `${higher}ล้าน${readGroup(value.slice(-6), true)}`;
};

/** Takes a fixed two-decimal string, e.g. Prisma.Decimal#toFixed(2), so no precision is lost. */
export const bahtText = (amount: string): string => {
  const match = /^(\d+)\.(\d{2})$/.exec(amount);
  if (!match) throw new Error("bahtText expects a non-negative amount with two decimals");
  const baht = match[1].replace(/^0+/, "");
  const satang = match[2];
  if (!baht && satang === "00") return "ศูนย์บาทถ้วน";
  return (baht ? `${readInteger(baht)}บาท` : "") + (satang === "00" ? "ถ้วน" : `${readGroup(satang.replace(/^0/, ""), false)}สตางค์`);
};
