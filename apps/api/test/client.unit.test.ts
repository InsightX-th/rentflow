import type { Request } from "express";
import { expect, test } from "vitest";
import { browserName, clientInfo, countryName, deviceName } from "../src/auth/client";

const from = (remoteAddress: string, headers: Record<string, string> = {}) =>
  clientInfo({ socket: { remoteAddress }, get: (name: string) => headers[name] } as unknown as Request);

test("only the web server on this machine may name the visitor's address", () => {
  const headers = { "x-client-ip": "203.0.113.7", "x-client-country": "TH" };
  expect(from("::ffff:127.0.0.1", headers)).toMatchObject({ ip: "203.0.113.7", country: "TH" });
  expect(from("198.51.100.4", headers)).toMatchObject({ ip: "198.51.100.4", country: null });
  expect(from("127.0.0.1", { "x-client-ip": "<script>", "x-client-country": "XX" })).toMatchObject({ ip: "127.0.0.1", country: null });
  expect(from("127.0.0.1", { "x-client-ip": "2001:db8::1" }).ip).toBe("2001:db8::1");
});

test("devices and browsers are named from what the browser reports", () => {
  const cases: [string, string | null, string, string][] = [
    ["Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1", null, "iPhone", "Safari"],
    ["Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Safari Line/15.1.0", null, "iPhone", "LINE"],
    ["Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36", null, "Mac", "Chrome"],
    ["Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36 Edg/140.0.0.0", null, "คอมพิวเตอร์ Windows", "Edge"],
    ["Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36", "SM-S928B", "Samsung SM-S928B", "Chrome"],
    ["Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36", null, "มือถือ Android", "Chrome"],
    ["Mozilla/5.0 (Linux; Android 14; Pixel 8 Build/UQ1A.240105.004; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/140.0.0.0 Mobile Safari/537.36", null, "Android Pixel 8", "Chrome"],
    ["Mozilla/5.0 (Android 14; Mobile; rv:140.0) Gecko/140.0 Firefox/140.0", null, "มือถือ Android", "Firefox"],
    ["curl/8.5.0", null, "ไม่ทราบอุปกรณ์", "ไม่ทราบเบราว์เซอร์"],
  ];
  for (const [agent, model, device, browser] of cases) expect([deviceName(agent, model), browserName(agent)], agent).toEqual([device, browser]);
  expect([countryName("TH"), countryName("T1"), countryName(null)]).toEqual(["ไทย", "เครือข่าย Tor", null]);
});
