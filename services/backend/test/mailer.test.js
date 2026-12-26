const test = require('node:test');
const assert = require('node:assert');
const { createMailer, orderEmail, mailSettings, rupees } = require('../src/mailer');

const EVENT = {
  type: 'order.placed', orderId: 'abcdef12-3456', invoiceNumber: 'INV-ABCDEF12', email: 'dana@example.com',
  name: 'Dana <b>Lee</b>', city: 'Bengaluru, Karnataka 560001', subtotalCents: 459800, shippingCents: 9900,
  taxCents: 82764, totalCents: 552464, items: 1, cardLast4: '4242',
  lines: [{ name: 'Charge Cube 65W', quantity: 2, priceCents: 229900 }],
};
const SETTINGS = { from: 'AJ Mart <orders@ajmart.dev>', storeUrl: 'http://shop.test' };

test('email is off until host, user and password are all set', () => {
  assert.strictEqual(mailSettings({}), null);
  assert.strictEqual(mailSettings({ SMTP_HOST: 'smtp.gmail.com', SMTP_PORT: '587' }), null);
  assert.strictEqual(mailSettings({ SMTP_HOST: 'smtp.gmail.com', SMTP_USER: 'me@gmail.com' }), null);
  assert.strictEqual(createMailer({ SMTP_HOST: 'smtp.gmail.com' }).enabled, false);
  const s = mailSettings({ SMTP_HOST: 'smtp.gmail.com', SMTP_PORT: '587', SMTP_USER: 'me@gmail.com', SMTP_PASSWORD: 'abcd efgh ijkl mnop' });
  assert.deepStrictEqual(s.transport, { host: 'smtp.gmail.com', port: 587, secure: false, auth: { user: 'me@gmail.com', pass: 'abcdefghijklmnop' } });
  assert.strictEqual(s.from, 'AJ Mart <me@gmail.com>');
  assert.strictEqual(mailSettings({ SMTP_HOST: 'h', SMTP_PORT: '465', SMTP_USER: 'u', SMTP_PASSWORD: 'p' }).transport.secure, true);
});

test('builds the order email with lines, totals and an escaped name', () => {
  const m = orderEmail(EVENT, SETTINGS);
  assert.strictEqual(m.to, 'dana@example.com');
  assert.strictEqual(m.subject, 'Order confirmed: INV-ABCDEF12 (₹5,524.64)');
  assert.match(m.text, /Charge Cube 65W x 2: ₹4,598/);
  assert.match(m.text, /GST \(18%\): ₹827.64/);
  assert.match(m.text, /http:\/\/shop\.test\/account/);
  assert.match(m.html, /Dana &lt;b&gt;Lee&lt;\/b&gt;/);
  assert.doesNotMatch(m.html, /<b>Lee<\/b>/);
  assert.strictEqual(orderEmail({ ...EVENT, email: '' }, SETTINGS), null);
  assert.strictEqual(rupees(12999000), '₹1,29,990');
});

test('free shipping is written as Free', () => {
  assert.match(orderEmail({ ...EVENT, shippingCents: 0 }, SETTINGS).text, /Shipping: Free/);
});

test('a failing mail server is counted, never thrown', async () => {
  const sent = [];
  const ok = createMailer({ SMTP_HOST: 'x', SMTP_USER: 'u', SMTP_PASSWORD: 'p' }, () => ({ sendMail: async (m) => sent.push(m) }));
  assert.strictEqual(await ok.send(EVENT), true);
  assert.strictEqual(sent.length, 1);
  const bad = createMailer({ SMTP_HOST: 'x', SMTP_USER: 'u', SMTP_PASSWORD: 'p' }, () => ({ sendMail: async () => { throw new Error('down'); } }));
  assert.strictEqual(await bad.send(EVENT), false);
  assert.strictEqual(bad.failed, 1);
});
