/** Matched anywhere in the text: these never occur inside an ordinary word. */
const phrases = [
  "ควย", "เหี้ย", "เย็ด", "เงี่ยน", "ระยำ", "สัส", "อีดอก", "ไอ้สัตว์",
  "โป๊", "เซ็กส์", "ไซด์ไลน์", "บาคาร่า", "คาสิโน", "พนัน", "สล็อต", "แทงบอล", "หวยออนไลน์", "เครดิตฟรี", "ไม่ผ่านเอเย่นต์",
];

/** Matched as whole words only: "บ้า" must not block "บ้าน", nor "กู" block "กูรู". */
const words = new Set([
  "กู", "มึง", "ไอ้", "บ้า", "หี", "หวย",
  "kuy", "fuck", "fucking", "f*ck", "shit", "bitch", "porn", "xxx", "nude", "escort", "viagra",
  "casino", "gambling", "betting", "jackpot", "baccarat", "sagame",
]);

const thaiWords = new Intl.Segmenter("th", { granularity: "word" });

export const hasBadWords = (text: string): boolean => {
  // The segmenter splits กูรู (guru) into กู + รู.
  const value = text.normalize("NFC").toLowerCase().replaceAll("กูรู", " ");
  return phrases.some((phrase) => value.includes(phrase)) ||
    value.split(/[^\p{L}\p{M}\p{N}*]+/u).some((part) => words.has(part)) ||
    [...thaiWords.segment(value)].some(({ segment }) => words.has(segment));
};

export const isCleanText = (text: string): boolean => !hasBadWords(text);
