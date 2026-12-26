// Formatting helpers for the payment form: they shape what the shopper types,
// the orders service still does the real checks.

/** Digits only: 16 in groups of 4, or 15 in 4-6-5 groups for American Express. */
export function formatCardNumber(value) {
  const all = value.replace(/\D/g, '');
  if (/^3[47]/.test(all)) {
    const digits = all.slice(0, 15);
    return [digits.slice(0, 4), digits.slice(4, 10), digits.slice(10, 15)].filter(Boolean).join(' ');
  }
  const digits = all.slice(0, 16);
  return digits.replace(/(\d{4})(?=\d)/g, '$1 ');
}

/** MM/YY, adding the slash after the month. */
export function formatExpiry(value) {
  const digits = value.replace(/\D/g, '').slice(0, 4);
  return digits.length > 2 ? `${digits.slice(0, 2)}/${digits.slice(2)}` : digits;
}

/** The card network, from the first digits, or '' while unknown. */
export function cardBrand(value) {
  const d = value.replace(/\D/g, '');
  if (/^4/.test(d)) return 'Visa';
  if (/^(5[1-5]|2[2-7])/.test(d)) return 'Mastercard';
  if (/^3[47]/.test(d)) return 'American Express';
  if (/^(60|65|81|82|508)/.test(d)) return 'RuPay';
  return '';
}

/** True for 16 digits, or 15 for American Express. */
export function isValidCardNumber(value) {
  const digits = value.replace(/\D/g, '');
  return digits.length === (/^3[47]/.test(digits) ? 15 : 16);
}
