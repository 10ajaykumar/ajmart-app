// Same rules as the backend, so the cart can show an estimate before checkout.
export const FREE_SHIPPING_FROM_CENTS = 499900; // ₹4,999 (amounts are in paise)
export const FLAT_SHIPPING_CENTS = 9900; // ₹99
export const TAX_PERCENT = 18; // GST

export function estimate(subtotalCents) {
  const shippingCents = subtotalCents === 0 || subtotalCents >= FREE_SHIPPING_FROM_CENTS ? 0 : FLAT_SHIPPING_CENTS;
  const taxCents = Math.round((subtotalCents * TAX_PERCENT) / 100);
  return { subtotalCents, shippingCents, taxCents, totalCents: subtotalCents + shippingCents + taxCents };
}
