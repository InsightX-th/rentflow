import { isIP } from "node:net";
import type { Request } from "express";

/** Where a sign-in came from, as far as the browser and the proxies in front of us say. */
export interface ClientInfo {
  ip: string | null;
  country: string | null;
  userAgent: string | null;
  model: string | null;
}

const plainIp = (value: string | undefined) => {
  const ip = value?.trim().replace(/^::ffff:/i, "") ?? "";
  return isIP(ip) ? ip : null;
};

const isLoopback = (ip: string | null) => ip === "::1" || Boolean(ip?.startsWith("127."));

export const clientInfo = (request: Pick<Request, "get" | "socket">): ClientInfo => {
  const peer = plainIp(request.socket.remoteAddress);
  // Only the web server on this machine may speak for someone else; anyone else could invent an address.
  const proxied = isLoopback(peer);
  const country = proxied ? request.get("x-client-country") : undefined;
  return {
    ip: (proxied ? plainIp(request.get("x-client-ip")) : null) ?? peer,
    // XX is Cloudflare's "unknown", T1 is Tor.
    country: country && /^([A-Z]{2}|T1)$/.test(country) && country !== "XX" ? country : null,
    userAgent: request.get("user-agent")?.slice(0, 400) || null,
    model: request.get("sec-ch-ua-model")?.replaceAll('"', "").trim().slice(0, 80) || null,
  };
};

/** Computers never report a model. iPads ask for desktop pages, so most of them look like a Mac. */
export const deviceName = (userAgent: string | null, model: string | null): string => {
  const agent = userAgent ?? "";
  if (agent.includes("iPhone")) return "iPhone";
  if (agent.includes("iPad")) return "iPad";
  if (agent.includes("Android")) {
    // Chrome hides the model behind a literal "K" and sends it in Sec-CH-UA-Model instead.
    const written = /Android [^;)]+; (?:[a-z]{2}-[a-z]{2}; )?([^;)]+?)(?: Build\/[^;)]*)?[;)]/i.exec(agent)?.[1];
    const name = model || (written && !["K", "Mobile", "Tablet"].includes(written) ? written : "");
    if (name) return /^SM-/i.test(name) ? `Samsung ${name}` : `Android ${name}`;
    return agent.includes("Mobile") ? "มือถือ Android" : "แท็บเล็ต Android";
  }
  if (agent.includes("Macintosh")) return "Mac";
  if (agent.includes("Windows")) return "คอมพิวเตอร์ Windows";
  if (agent.includes("CrOS")) return "Chromebook";
  if (agent.includes("Linux")) return "คอมพิวเตอร์ Linux";
  return "ไม่ทราบอุปกรณ์";
};

/** Order matters: every browser also claims to be the ones below it. */
const browsers: readonly (readonly [RegExp, string])[] = [
  [/\bLine\//, "LINE"], [/FBAN|FBAV/, "Facebook"], [/\bEdg(?:A|iOS)?\//, "Edge"], [/\bOPR\//, "Opera"],
  [/SamsungBrowser\//, "Samsung Internet"], [/\b(?:Firefox|FxiOS)\//, "Firefox"], [/\b(?:Chrome|CriOS)\//, "Chrome"], [/\bSafari\//, "Safari"],
];

export const browserName = (userAgent: string | null): string =>
  browsers.find(([pattern]) => pattern.test(userAgent ?? ""))?.[1] ?? "ไม่ทราบเบราว์เซอร์";

const regions = new Intl.DisplayNames(["th"], { type: "region" });
export const countryName = (code: string | null): string | null => code === "T1" ? "เครือข่าย Tor" : code && (regions.of(code) ?? code);
