import { defineNuxtConfig } from "nuxt/config";

export default defineNuxtConfig({
  compatibilityDate: "2025-07-15",
  devtools: { enabled: true },

  modules: ["@nuxt/ui", "@nuxt/icon", "@nuxt/fonts"],

  css: ["~/assets/css/main.css"],

  fonts: {
    families: [
      { name: "K2D", provider: "google", weights: [400, 500, 600, 700], subsets: ["thai", "latin"] },
      { name: "JetBrains Mono", provider: "google", weights: [400, 500] },
    ],
  },

  // Old addresses kept for bookmarks.
  routeRules: {
    "/rentals/quotations": { redirect: "/quotations" },
    "/rentals/contracts": { redirect: "/contracts" },
  },

  runtimeConfig: {
    apiBase: process.env.NUXT_API_BASE || "http://127.0.0.1:4300/api",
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
      title: "RentFlow — AV Rental ERP",
      htmlAttrs: { lang: "th" },
      meta: [
        { charset: "utf-8" },
        { name: "viewport", content: "width=device-width, initial-scale=1, viewport-fit=cover" },
        {
          name: "description",
          content: "ระบบบริหารงานเช่าอุปกรณ์ แสง สี เสียง และจอ LED แบบครบวงจร",
        },
      ],
      link: [{ rel: "icon", type: "image/svg+xml", href: "/brand/logo.svg" }],
    },
  },
});
