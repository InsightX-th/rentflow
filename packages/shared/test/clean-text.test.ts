import { describe, expect, test } from "vitest";
import { hasBadWords } from "../src/clean-text";

describe("hasBadWords", () => {
  test.each(["ไอ้บ้า", "กูไม่เอา", "มึงมาแล้ว", "งานเหี้ยๆ", "What the FUCK", "f*ck", "เว็บพนันออนไลน์", "Casino Night"])(
    "blocks %s", (text) => expect(hasBadWords(text)).toBe(true));
  test.each([
    "บ้านคุณกมลวรรณ", "พัทยา บีช คลับ", "พระนครศรีอยุธยา", "คุณวิทยา ดาวเด่น", "ใบแจ้งหนี้และมัดจำ", "กูรูซาวด์", "กู้ภัย", "สัตวแพทย์",
    "security deposit", "e-wallet", "Essex Hall", "Slot loading rack", "Scunthorpe", "Manufacturer", "ไมโครโฟน Shure SM58", "ห้องประชุมหีบเพลง", "",
  ])("allows %s", (text) => expect(hasBadWords(text)).toBe(false));
});
