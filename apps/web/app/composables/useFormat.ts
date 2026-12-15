import type { Money } from "~/types/api";

/**
 * Locale-aware formatters for money and dates.
 * Prisma Decimal fields arrive as strings, so everything is normalised
 * through Number() first.
 */
export const useFormat = () => {
  const { locale } = useI18n();

  const intlLocale = computed(() => (locale.value === "th" ? "th-TH" : "en-US"));

  const toNumber = (value: Money | null | undefined): number => {
    const n = Number(value ?? 0);
    return Number.isFinite(n) ? n : 0;
  };

  const formatMoney = (value: Money | null | undefined): string =>
    new Intl.NumberFormat(intlLocale.value, {
      style: "currency",
      currency: "THB",
      minimumFractionDigits: 0,
      maximumFractionDigits: 2,
    }).format(toNumber(value));

  const formatNumber = (value: number | null | undefined): string =>
    new Intl.NumberFormat(intlLocale.value).format(toNumber(value));

  const formatDate = (value: string | null | undefined): string => {
    if (!value) return "—";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "—";
    return new Intl.DateTimeFormat(intlLocale.value, {
      day: "numeric",
      month: "short",
      year: "numeric",
    }).format(date);
  };

  const formatDateTime = (value: string | null | undefined): string => {
    if (!value) return "—";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "—";
    return new Intl.DateTimeFormat(intlLocale.value, {
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }).format(date);
  };

  return { toNumber, formatMoney, formatNumber, formatDate, formatDateTime };
};