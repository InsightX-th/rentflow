import { expect, test } from "vitest";
import { parseSkill } from "../app/utils/skill-file";

test("a SKILL.md fills in the form", () => {
  expect(parseSkill('---\nname: quote-reply\ndescription: "ใช้เมื่อ: ตอบลูกค้า"\n---\n\n# Steps\n1. ทักทาย\n---\nจบ\n', "SKILL.md"))
    .toEqual({ name: "quote-reply", description: "ใช้เมื่อ: ตอบลูกค้า", content: "# Steps\n1. ทักทาย\n---\nจบ" });
  expect(parseSkill("---\r\nname: a\r\ndescription: >-\r\n  first line\r\n  second line\r\n---\r\nBody", "x.md"))
    .toEqual({ name: "a", description: "first line second line", content: "Body" });
  expect(parseSkill("แค่คำสั่ง", "ทวงเงิน.md")).toEqual({ name: "ทวงเงิน", description: "", content: "แค่คำสั่ง" });
});
