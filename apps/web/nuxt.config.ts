import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parseEnv } from "node:util";
import { defineNuxtConfig } from "nuxt/config";

// The whole repository shares the .env at its root. Only these two values are read here:
// the rest of that file (database, secrets) must not reach the web app.
const envFile = fileURLToPath(new URL("../../.env", import.meta.url));
const shared = existsSync(envFile) ? parseEnv(readFileSync(envFile, "utf8")) : {};
const setting = (name: "NUXT_PUBLIC_TURNSTILE_SITE_KEY" | "NUXT_API_BASE") => process.env[name] || shared[name] || "";
const siteKey = setting("NUXT_PUBLIC_TURNSTILE_SITE_KEY");

export default defineNuxtConfig({
  compatibilityDate: "2025-07-15",
  devtools: { enabled: true },

  modules: ["@nuxt/ui", "@nuxt/icon", "@nuxt/fonts", "@nuxtjs/turnstile"],

  // The API checks the answer (apps/api/src/auth/turnstile.ts); this side only needs the public key.
  // Set NUXT_PUBLIC_TURNSTILE_SITE_KEY in production. In development, Cloudflare's published
  // test key shows a widget that always passes.
  turnstile: { siteKey },
  // Read once at start, so a changed key needs a restart. Without it the page and the API use keys that do not match.
  watch: [envFile],
  $development: { turnstile: { siteKey: siteKey || "1x00000000000000000000AA" } },

  css: ["~/assets/css/main.css"],

  fonts: {
    families: [
      { name: "K2D", provider: "google", weights: [400, 500, 600, 700], subsets: ["thai", "latin"] },
      { name: "JetBrains Mono", provider: "google", weights: [400, 500] },
    ],
  },

  routeRules: {
    "/**": {
      headers: {
        // Android Chrome only tells its phone model to sites that ask; the sign-in history shows it.
        "accept-ch": "Sec-CH-UA-Model",
        // No other site may frame us. Browsers ignore HSTS over plain HTTP, so development is unaffected.
        "content-security-policy": "frame-ancestors 'self'",
        "x-frame-options": "SAMEORIGIN",
        "x-content-type-options": "nosniff",
        "referrer-policy": "strict-origin-when-cross-origin",
        "strict-transport-security": "max-age=15552000",
      },
    },
    // Keeps other sites from showing our photos and files even in an <img>.
    "/api/**": { headers: { "cross-origin-resource-policy": "same-origin" } },
    // Old addresses kept for bookmarks.
    "/rentals/quotations": { redirect: "/quotations" },
    "/rentals/contracts": { redirect: "/contracts" },
    "/guide/index.html": { redirect: "/guide" },
  },

  runtimeConfig: {
    apiBase: setting("NUXT_API_BASE") || "http://127.0.0.1:4300/api",
    public: {
      appName: "RentFlow",
    },
  },

  typescript: {
    strict: true,
    typeCheck: false,
  },

  app: {
    head: {
      title: "RentFlow — ระบบบริหารงานเช่า",
      htmlAttrs: { lang: "th" },
      meta: [
        { charset: "utf-8" },
        { name: "viewport", content: "width=device-width, initial-scale=1, viewport-fit=cover" },
        {
          name: "description",
          content: "ระบบบริหารงานเช่าแบบครบวงจร",
        },
      ],
      link: [{ rel: "icon", type: "image/svg+xml", href: "/brand/logo.svg" }],
    },
  },
});
