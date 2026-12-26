// Pricing, address and card rules. Pure functions, amounts in paise (₹1 = 100).
const { HttpError } = require('./http');

const FREE_SHIPPING_FROM_CENTS = 499_900;
const FLAT_SHIPPING_CENTS = 9_900;
const TAX_PERCENT = 18;
/** Test card that is always declined. 4242 4242 4242 4242 is approved. */
const DECLINED_CARD = '4000000000000002';
const SHIPPING_LIMITS = { fullName: 120, address: 200, city: 80, state: 80, postalCode: 20, country: 60 };

/** ₹99 shipping, free from ₹4,999; 18% GST on the subtotal. */
function totals(lines) {
  const subtotalCents = lines.reduce((n, l) => n + l.priceCents * l.quantity, 0);
  const shippingCents = subtotalCents === 0 || subtotalCents >= FREE_SHIPPING_FROM_CENTS ? 0 : FLAT_SHIPPING_CENTS;
  const taxCents = Math.round((subtotalCents * TAX_PERCENT) / 100);
  return { subtotalCents, shippingCents, taxCents, totalCents: subtotalCents + shippingCents + taxCents };
}

/** Returns the clean { shipping, card } of a checkout request, or throws a 400 that lists every problem. */
function readCheckout(body) {
  const errors = [];
  // Line breaks become spaces, so an address field can never add lines to the order email.
  const text = (v) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '');

  const shipping = {};
  for (const [field, max] of Object.entries(SHIPPING_LIMITS)) {
    shipping[field] = text(body?.shipping?.[field]);
    if (!shipping[field]) errors.push(`${field}: must not be blank`);
    else if (shipping[field].length > max) errors.push(`${field}: must be ${max} characters or fewer`);
  }
  if (shipping.postalCode && !/^[0-9]{6}$/.test(shipping.postalCode)) errors.push('postalCode: PIN code must be 6 digits');

  const card = { number: text(body?.card?.number), expiry: text(body?.card?.expiry), cvc: text(body?.card?.cvc) };
  if (!/^[0-9 ]{12,23}$/.test(card.number)) errors.push('number: Card number must be digits');
  if (!/^(0[1-9]|1[0-2])\/[0-9]{2}$/.test(card.expiry)) errors.push('expiry: Expiry must be MM/YY');
  if (!/^[0-9]{3,4}$/.test(card.cvc)) errors.push('cvc: CVC must be 3 or 4 digits');

  if (errors.length) throw new HttpError(400, errors);
  return { shipping, card };
}

/** 16 digits, or 15 for American Express (numbers starting 34 or 37). */
const hasValidLength = (digits) => digits.length === (/^3[47]/.test(digits) ? 15 : 16);

/** Demo payment: no money moves. Returns the last four digits, the only part of the card that is kept. */
function charge(card, today = new Date()) {
  const digits = card.number.replaceAll(' ', '');
  if (!hasValidLength(digits)) throw new HttpError(402, 'Enter the 16-digit card number.');
  const [month, year] = card.expiry.split('/').map(Number);
  const isExpired = (2000 + year) * 12 + month < today.getUTCFullYear() * 12 + today.getUTCMonth() + 1;
  if (isExpired) throw new HttpError(402, 'The card has expired.');
  if (digits === DECLINED_CARD) throw new HttpError(402, 'The card was declined. Try another card.');
  return digits.slice(-4);
}

module.exports = { totals, readCheckout, charge, hasValidLength, TAX_PERCENT };
