// The shopper's journey: cart, checkout, order history, invoice and the admin pages.
const { test, before, after } = require('node:test');
const assert = require('node:assert');
const { startStore } = require('./helpers');
const { purgeOldCarts } = require('../src/cart');

const SHIPPING = { fullName: 'Dana Lee', address: '1 Main St', city: 'Bengaluru', state: 'Karnataka', postalCode: '560001', country: 'India' };
const GOOD = '4242 4242 4242 4242';
const DECLINED = '4000 0000 0000 0002';

let store;
before(async () => { store = await startStore(); });
after(() => store.close());

const put = (token, productId, quantity) => store.call('POST', '/cart/items', { token, body: { productId, quantity } });
const cart = async (token) => (await store.call('GET', '/cart', { token })).body;
const pay = (token, number = GOOD, shipping = SHIPPING) =>
  store.call('POST', '/orders/checkout', { token, body: { shipping, card: { number, expiry: '12/40', cvc: '123' } } });

test('cart adds up quantities and belongs to one shopper', async () => {
  const [ana, bea] = [await store.shopper(), await store.shopper()];
  const { id } = await store.product('Orbit Buds Pro');
  await put(ana, id, 2);
  const res = await put(ana, id); // no quantity means one more
  assert.deepStrictEqual([res.body.units, res.body.subtotalCents], [3, 3 * 499_900]);
  assert.match(res.body.items[0].imageUrl, /^\/api\/products\/images\//);
  assert.deepStrictEqual(await cart(bea), { items: [], units: 0, subtotalCents: 0 });
});

test('cart checks quantity, stock and product', async () => {
  const token = await store.shopper();
  const { id } = await store.product('Charge Cube 65W'); // 4 in stock
  assert.strictEqual((await put(token, id, 5)).status, 409);
  for (const bad of [-3, 21, 1.5, '2']) assert.strictEqual((await put(token, id, bad)).status, 400, String(bad));
  assert.strictEqual((await put(token, 'nope', 1)).status, 404);
  assert.strictEqual((await put(token, undefined, 1)).status, 400);
});

test('cart quantity can be changed, removed and cleared', async () => {
  const token = await store.shopper();
  const { id } = await store.product('Orbit Buds Pro');
  const url = `/cart/items/${id}`;
  await put(token, id, 2);
  assert.strictEqual((await store.call('PATCH', url, { token, body: { quantity: 5 } })).body.units, 5);
  assert.strictEqual((await store.call('PATCH', url, { token, body: {} })).status, 400);
  assert.strictEqual((await store.call('PATCH', url, { token, body: { quantity: 0 } })).body.units, 0);
  await put(token, id, 1);
  assert.strictEqual((await store.call('DELETE', url, { token })).body.units, 0);
  await put(token, id, 1);
  assert.strictEqual((await store.call('DELETE', '/cart', { token })).status, 204);
  assert.strictEqual((await cart(token)).units, 0);
});

test('only carts untouched for a week are removed', async () => {
  const [old, fresh] = [await store.shopper(), await store.shopper()];
  const { id } = await store.product('Orbit Buds Pro');
  await put(old, id, 1);
  await store.db.query("UPDATE cart_items SET updated_at = now() - interval '8 days'");
  await put(fresh, id, 1);
  await purgeOldCarts(store.db);
  assert.deepStrictEqual([(await cart(old)).units, (await cart(fresh)).units], [0, 1]);
});

test('removing one item keeps the rest of the cart for another week', async () => {
  const token = await store.shopper();
  const [buds, mouse] = [await store.product('Orbit Buds Pro'), await store.product('Glide Mouse')];
  await put(token, buds.id, 1);
  await store.db.query("UPDATE cart_items SET updated_at = now() - interval '8 days' WHERE product_id = $1", [buds.id]);
  await put(token, mouse.id, 1);
  await store.call('DELETE', `/cart/items/${mouse.id}`, { token });
  await purgeOldCarts(store.db);
  assert.strictEqual((await cart(token)).units, 1);
});

test('line breaks in the address become spaces', async () => {
  const token = await store.shopper();
  await put(token, (await store.product('Pulse Band 4')).id, 1);
  assert.strictEqual((await pay(token, GOOD, { ...SHIPPING, fullName: 'Dana\r\n\r\nLee' })).body.shipping.fullName, 'Dana Lee');
});

test('checkout takes stock, saves the order, empties the cart and sends the email', async () => {
  const token = await store.shopper();
  const mouse = await store.product('Glide Mouse');
  await put(token, mouse.id, 2);
  const { status, body } = await pay(token);
  assert.strictEqual(status, 201);
  assert.deepStrictEqual([body.subtotalCents, body.shippingCents, body.taxCents, body.totalCents], [359_800, 9_900, 64_764, 434_464]);
  assert.deepStrictEqual([body.status, body.cardLast4, body.lines[0].quantity], ['PAID', '4242', 2]);
  assert.deepStrictEqual(body.shipping, SHIPPING);
  assert.strictEqual((await store.product('Glide Mouse')).stock, mouse.stock - 2);
  assert.strictEqual((await cart(token)).units, 0);
  assert.strictEqual(store.emails.at(-1).orderId, body.id);

  assert.strictEqual((await store.call('GET', '/orders', { token })).body[0].id, body.id);
  assert.deepStrictEqual((await store.call('GET', '/orders', { token: await store.shopper() })).body, []);
  assert.deepStrictEqual((await pay(token)).body.errors, ['Your cart is empty.']);
});

test('the browser cannot set the price', async () => {
  const token = await store.shopper();
  const { id, priceCents } = await store.product('Glide Mouse');
  const res = await store.call('POST', '/cart/items', { token, body: { productId: id, quantity: 1, priceCents: 1 } });
  assert.strictEqual(res.body.subtotalCents, priceCents);
});

test('a declined card changes nothing', async () => {
  const token = await store.shopper();
  const before = await store.product('Halo Over-Ear');
  await put(token, before.id, 1);
  const sent = store.emails.length;
  assert.strictEqual((await pay(token, DECLINED)).status, 402);
  assert.strictEqual((await store.product('Halo Over-Ear')).stock, before.stock);
  assert.strictEqual((await cart(token)).units, 1);
  assert.deepStrictEqual((await store.call('GET', '/orders', { token })).body, []);
  assert.strictEqual(store.emails.length, sent);
});

test('checkout is all or nothing when something sold out or was deleted', async () => {
  const token = await store.shopper();
  const [cube, band, kettle] = [await store.product('Charge Cube 65W'), await store.product('Pulse Band 4'), await store.product('Brew Smart Kettle')];
  await put(token, band.id, 1);
  await put(token, cube.id, 3);
  await put(token, kettle.id, 1);
  await store.db.query('UPDATE products SET stock = 1 WHERE id = $1', [cube.id]);
  await store.db.query('DELETE FROM products WHERE id = $1', [kettle.id]);
  const res = await pay(token);
  assert.strictEqual(res.status, 409);
  assert.deepStrictEqual(res.body.errors.toSorted(), ['A product in your cart is no longer sold.', 'Only 1 left of Charge Cube 65W.']);
  assert.strictEqual((await store.product('Pulse Band 4')).stock, band.stock);
});

test('checkout lists every problem with the address and card', async () => {
  const token = await store.shopper();
  const res = await store.call('POST', '/orders/checkout', { token, body: { shipping: { ...SHIPPING, city: ' ', postalCode: '12' }, card: { number: 'x' } } });
  assert.strictEqual(res.status, 400);
  assert.strictEqual(res.body.errors.length, 5);
  assert.strictEqual((await store.call('POST', '/orders/checkout', { token })).status, 400);
});

test('the invoice opens for its owner and an admin only', async () => {
  const token = await store.shopper();
  await put(token, (await store.product('NovaBook Air 14')).id, 1);
  const { body: order } = await pay(token);
  const url = `/orders/${order.id}/invoice`;
  const invoice = await store.call('GET', url, { token });
  assert.strictEqual(invoice.headers.get('content-type'), 'application/pdf');
  assert.match(invoice.headers.get('content-disposition'), /AJMart-INV-[0-9A-F]{8}\.pdf/);
  assert.strictEqual(invoice.body.subarray(0, 4).toString(), '%PDF');
  assert.strictEqual((await store.call('GET', url, { token: await store.admin() })).status, 200);
  assert.strictEqual((await store.call('GET', url, { token: await store.shopper() })).status, 404);
  assert.strictEqual((await store.call('GET', '/orders/nope/invoice', { token })).status, 404);
  assert.strictEqual((await store.call('GET', url)).status, 401);
});

test('admin sees all orders, the totals and the activity feed; shoppers do not', async () => {
  const shopper = await store.shopper();
  await put(shopper, (await store.product('Stride Watch')).id, 1);
  const { body: order } = await pay(shopper);
  const admin = await store.admin();
  const all = (await store.call('GET', '/orders/all', { token: admin })).body;
  assert.strictEqual(all[0].id, order.id);

  const stats = (await store.call('GET', '/orders/stats', { token: admin })).body;
  assert.strictEqual(stats.orders, all.length);
  assert.strictEqual(stats.revenueCents, all.reduce((n, o) => n + o.totalCents, 0));
  assert.ok(stats.topProducts.some((p) => p.name === 'Stride Watch' && p.units === 1));

  const [note] = (await store.call('GET', '/notifications', { token: admin })).body;
  assert.match(note.message, /^New order [0-9a-f]{8} for ₹17,698.82 \(1 item\) from s\*\*\*@example\.com$/);

  for (const url of ['/orders/all', '/orders/stats', '/notifications']) {
    assert.strictEqual((await store.call('GET', url, { token: shopper })).status, 403, url);
  }
});
