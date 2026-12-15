/** Prices on a quotation include VAT; the document shows the tax that is inside the total. */
export const VAT_PERCENT = 7;

export interface QuotationLine { quantity: number; unitPrice: number; discountPercent?: number }
export interface QuotationTerms { discount: number; shippingFee: number; depositPercent: number }

const minor = (baht: number) => Math.round(baht * 100);

/** Every result is in satang, so sums are exact. */
export const quotationAmounts = (lines: readonly QuotationLine[], { discount, shippingFee, depositPercent }: QuotationTerms) => {
  const totals = lines.map(({ quantity, unitPrice, discountPercent = 0 }) =>
    Math.round(Math.round(minor(unitPrice) * (100 - discountPercent) / 100) * quantity));
  const regular = lines.reduce((sum, { quantity, unitPrice }) => sum + Math.round(minor(unitPrice) * quantity), 0);
  const price = totals.reduce((sum, value) => sum + value, 0);
  const extraDiscount = minor(discount);
  const shipping = minor(shippingFee);
  const withVat = price - extraDiscount + shipping;
  const beforeVat = Math.round(withVat * 100 / (100 + VAT_PERCENT));
  // The security deposit is rounded to whole baht and is not charged on shipping.
  const deposit = Math.round((price - extraDiscount) / 100 * (depositPercent / 100)) * 100;
  return { lines: totals, regular, price, extraDiscount, shipping, withVat, beforeVat, vat: withVat - beforeVat, deposit, net: withVat + deposit };
};
