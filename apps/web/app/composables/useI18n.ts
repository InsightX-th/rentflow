import { dictionaries, type Locale } from "~/i18n/dictionaries";

export type { Locale };

const getNestedValue = (obj: unknown, path: string): unknown => {
  return path.split(".").reduce<unknown>((acc, key) => {
    if (acc && typeof acc === "object" && key in (acc as Record<string, unknown>)) {
      return (acc as Record<string, unknown>)[key];
    }
    return undefined;
  }, obj);
};

/**
 * Lightweight i18n for the RentFlow admin UI.
 *
 * Replaces @nuxtjs/i18n (which is incompatible with the rolldown-vite client
 * build in Nuxt 4.7). Translations live in `app/i18n/dictionaries.ts`; the
 * chosen locale is persisted in a cookie so SSR and the client agree.
 */
export const useI18n = () => {
  const cookie = useCookie<Locale>("rentflow_locale", {
    default: () => "th",
    sameSite: "lax",
  });

  const locale = useState<Locale>("locale", () => cookie.value ?? "th");

  const setLocale = (next: Locale) => {
    locale.value = next;
    cookie.value = next;
  };

  const toggleLocale = () => setLocale(locale.value === "th" ? "en" : "th");

  /** Translate a dotted key, e.g. t("nav.dashboard"). Supports {param} interpolation. */
  const t = (key: string, params?: Record<string, string | number>): string => {
    const dict = dictionaries[locale.value] ?? dictionaries.th;
    const value = getNestedValue(dict, key);
    let result = typeof value === "string" ? value : key;
    if (params) {
      result = result.replace(/\{(\w+)\}/g, (_match, name) =>
        name in params ? String(params[name]) : `{${name}}`,
      );
    }
    return result;
  };

  return { locale, setLocale, toggleLocale, t };
};