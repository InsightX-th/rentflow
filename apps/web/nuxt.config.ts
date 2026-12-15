import { defineNuxtConfig } from "nuxt/config";

export default defineNuxtConfig({
  compatibilityDate: "2025-07-15",
  devtools: { enabled: true },

  modules: ["@nuxt/ui", "@nuxt/icon", "@nuxt/fonts"],

  css: ["~/assets/css/main.css"],

  fonts: {
    families: [
      { name: "Inter", provider: "google", weights: [400, 500, 600, 700] },
      { name: "Noto Sans Thai", provider: "google", weights: [400, 500, 600, 700] },
      { name: "JetBrains Mono", provider: "google", weights: [400, 500] },
    ],
  },

  runtimeConfig: {
    // Server-side only: base URL of the NestJS API used by the server proxy.
    // Port 4300 (4000 is taken by another app). Use 127.0.0.1, not localhost,
    // to avoid IPv6 (::1) resolution when the API listens on IPv4 only.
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
        { name: "viewport", content: "width=device-width, initial-scale=1" },
        {
          name: "description",
          content:
            "ระบบบริหารงานเช่าอุปกรณ์ แสง สี เสียง และจอ LED แบบครบวงจร",
        },
      ],
      link: [{ rel: "icon", type: "image/svg+xml", href: "/brand/logo.svg" }],
    },
  },
});