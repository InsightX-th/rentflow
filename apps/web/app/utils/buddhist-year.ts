/** The calendar component always prints Gregorian years; Thai users read พ.ศ. */
export const buddhistHeading = (heading: string, locale: string): string =>
  locale === "th" ? heading.replace(/\d{4}/g, (year) => String(Number(year) + 543)) : heading;
