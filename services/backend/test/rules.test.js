const { test } = require('node:test');
const assert = require('node:assert');
const { totals, charge, hasValidLength } = require('../src/checkout-rules');
const PDFDocument = require('pdfkit');
const { rupees, safe, wrap, invoicePdf } = require('../src/invoice');
const { mask } = require('../src/orders');
const { storageFromEnv } = require('../src/storage');

const TODAY = new Date('2026-12-15T00:00:00Z');
const card = (number, expiry = '12/30') => ({ number, expiry, cvc: '123' });

test('shipping is ₹99 below ₹4,999 and GST is 18%', () => {
  assert.deepStrictEqual(totals([{ priceCents: 179_900, quantity: 1 }]),
    { subtotalCents: 179_900, shippingCents: 9_900, taxCents: 32_382, totalCents: 222_182 });
  assert.strictEqual(totals([{ priceCents: 249_950, quantity: 2 }]).shippingCents, 0);
  assert.strictEqual(totals([]).totalCents, 0);
});

test('cards: approved, too short, expired, declined', () => {
  assert.strictEqual(charge(card('4242 4242 4242 4242'), TODAY), '4242');
  assert.strictEqual(charge(card('4242424242424242', '12/26'), TODAY), '4242'); // valid until the end of its month
  assert.throws(() => charge(card('42424242424242'), TODAY), { status: 402, message: /16-digit/ });
  assert.throws(() => charge(card('4242424242424242', '11/26'), TODAY), { status: 402, message: /expired/ });
  assert.throws(() => charge(card('4000000000000002'), TODAY), { status: 402, message: /declined/ });
  assert.ok(hasValidLength('378282246310005'));
  assert.ok(!hasValidLength('12345678901234567'));
});

test('invoice text uses Indian grouping and only letters the fonts have', () => {
  assert.strictEqual(rupees(12_999_000), 'Rs. 1,29,990.00');
  assert.strictEqual(rupees(50), 'Rs. 0.50');
  assert.strictEqual(rupees(1_000_000_000), 'Rs. 1,00,00,000.00');
  assert.strictEqual(safe('Café ₹'), 'Café ?');
});

test('long addresses and emails wrap on the invoice, with nothing lost', () => {
  const doc = new PDFDocument().font('Helvetica').fontSize(10);
  for (const s of ['Flat 402, Sai Residency, Road No. 12, Banjara Hills', `${'w'.repeat(60)}@example.com`]) {
    const lines = wrap(doc, s, 175);
    assert.ok(lines.length > 1 && lines.every((l) => doc.widthOfString(l) <= 175));
    assert.strictEqual(lines.join('').replaceAll(' ', ''), s.replaceAll(' ', ''));
  }
});

test('a long invoice continues on a second page', async () => {
  const lines = Array.from({ length: 40 }, (_, i) => ({ name: `Item ${i}`, priceCents: 100, quantity: 1 }));
  const pdf = await invoicePdf({
    id: 'abcdef12-0000-0000-0000-000000000000', createdAt: TODAY, cardLast4: '4242', userEmail: 'a@b.co', ...totals(lines), lines,
    shipping: { fullName: 'A', address: 'B', city: 'C', state: 'D', postalCode: '560001', country: 'India' },
  });
  assert.strictEqual(pdf.toString('latin1').match(/\/Type \/Page\b/g).length, 2);
});

test('emails are masked and wrong storage settings are refused', () => {
  assert.strictEqual(mask('dana@example.com'), 'd***@example.com');
  assert.strictEqual(mask(undefined), 'a customer');
  assert.throws(() => storageFromEnv({ IMAGE_STORAGE: 'ftp' }), /local/);
  assert.throws(() => storageFromEnv({ IMAGE_STORAGE: 's3' }), /S3_BUCKET/);
});
