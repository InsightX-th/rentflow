import { expect, test } from "vitest";
import { alertKey, deliverable, thaiClock, wants } from "../src/mail/mail.service";

test("demo and local addresses are never mailed", () => {
  expect(["a@rentflow.demo", "owner@rentflow.local", "a@example.com", "a@x.test", "a@localhost"].some(deliverable)).toBe(false);
  expect(["a@company.co.th", "a@democracy.org", "a@local.co", "a@demo.com"].every(deliverable)).toBe(true);
});
test("owners are in unless they opt out, others are out unless they opt in", () => {
  expect(wants({ role: "OWNER", mailUrgent: null, mailDigest: false })).toEqual({ urgent: true, digest: false });
  expect(wants({ role: "SALES", mailUrgent: null, mailDigest: true })).toEqual({ urgent: false, digest: true });
});
test("the day turns over at midnight in Thailand", () => expect(thaiClock(new Date("2026-12-16T18:30:00Z"))).toEqual({ day: "2026-12-17", hour: 1 }));
test("a growing shortage is the same shortage", () => {
  expect(alertKey("short:abc:3")).toBe(alertKey("short:abc:5"));
  expect(alertKey("task:1:late")).toBe("task:1:late");
});
