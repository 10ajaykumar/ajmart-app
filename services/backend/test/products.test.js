const { test, before, after } = require('node:test');
const assert = require('node:assert');
const { startStore } = require('./helpers');
const { CATALOG, seedProducts, restoreStarterImages } = require('../src/seed');

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const DETAILS = { name: 'Test Lamp', description: 'A lamp for tests.', category: 'gadgets', price: '1999', stock: '4' };

let store;
let admin;
before(async () => { store = await startStore(); admin = await store.admin(); });
after(() => store.close());

function form(fields, image, type = 'image/png') {
  const data = new FormData();
  for (const [k, v] of Object.entries(fields)) data.append(k, v);
  if (image) data.append('image', new Blob([image], { type }), 'picture');
  return data;
}
const keyOf = (p) => p.imageUrl.split('/').pop();
const add = (fields, image, type, token = admin) => store.call('POST', '/products', { token, form: form(fields, image, type) });

test('starts with 18 products that have photos, and seeds only once', async () => {
  const { body } = await store.call('GET', '/products');
  assert.strictEqual(body.length, 18);
  assert.strictEqual(body.length, CATALOG.length);
  const image = await store.call('GET', body[0].imageUrl.replace('/api', ''));
  assert.strictEqual(image.headers.get('content-type'), 'image/jpeg');
  assert.ok(image.body.length > 10_000);
  assert.strictEqual(await seedProducts(store.db, store.storage), 0);
});

test('filters by category and searches, treating % as a plain character', async () => {
  const audio = (await store.call('GET', '/products?category=audio')).body;
  assert.ok(audio.length > 0 && audio.every((p) => p.category === 'audio'));
  const names = async (q) => (await store.call('GET', `/products?q=${encodeURIComponent(q)}`)).body.map((p) => p.name);
  assert.deepStrictEqual(await names('KETTLE'), ['Brew Smart Kettle']);
  assert.deepStrictEqual(await names('%'), ['Keys Mechanical 75']);
  assert.deepStrictEqual(await names("' OR 1=1 --"), []);
});

test('admin adds, edits and deletes a product with its picture', async () => {
  const created = await add(DETAILS, PNG);
  assert.strictEqual(created.status, 201);
  assert.strictEqual(created.body.priceCents, 199_900);
  const oldKey = keyOf(created.body);
  assert.deepStrictEqual(await store.storage.get(oldKey), PNG);

  const url = `/products/${created.body.id}`;
  const edited = await store.call('PATCH', url, { token: admin, form: form({ name: 'Renamed', price: '2499.50' }, PNG, 'image/webp') });
  assert.strictEqual(edited.status, 200);
  assert.deepStrictEqual([edited.body.name, edited.body.priceCents, edited.body.stock, edited.body.category], ['Renamed', 249_950, 4, 'gadgets']);
  assert.ok(keyOf(edited.body).endsWith('.webp'));
  assert.strictEqual(await store.storage.get(oldKey), null);

  assert.strictEqual((await store.call('DELETE', url, { token: admin })).status, 204);
  assert.strictEqual((await store.call('GET', url)).status, 404);
  assert.strictEqual(await store.storage.get(keyOf(edited.body)), null);
});

test('editing without a picture keeps the picture', async () => {
  const p = await store.product('Glide Mouse');
  const res = await store.call('PATCH', `/products/${p.id}`, { token: admin, form: form({ stock: '7' }) });
  assert.strictEqual(res.body.stock, 7);
  assert.strictEqual(res.body.imageUrl, p.imageUrl);
  assert.strictEqual(res.body.priceCents, p.priceCents);
});

test('refuses bad details and bad pictures', async () => {
  assert.strictEqual((await add({ ...DETAILS, category: 'toys', price: 'abc', stock: '1.5' }, PNG)).body.errors.length, 3);
  assert.strictEqual((await add({ ...DETAILS, price: '0' }, PNG)).status, 400);
  assert.deepStrictEqual((await add(DETAILS)).body.errors, ['Choose an image.']);
  assert.deepStrictEqual((await add(DETAILS, PNG, 'text/plain')).body.errors, ['Image must be JPG, PNG or WEBP.']);
  assert.deepStrictEqual((await add(DETAILS, Buffer.alloc(5 * 1024 * 1024 + 1))).body.errors, ['Image must be 5 MB or smaller.']);
});

test('only admins can change products', async () => {
  const p = await store.product('Glide Mouse');
  const shopper = await store.shopper();
  for (const [token, status] of [[undefined, 401], [shopper, 403]]) {
    assert.strictEqual((await store.call('POST', '/products', { token, form: form(DETAILS, PNG) })).status, status);
    assert.strictEqual((await store.call('PATCH', `/products/${p.id}`, { token, form: form({ stock: '1' }) })).status, status);
    assert.strictEqual((await store.call('DELETE', `/products/${p.id}`, { token })).status, status);
  }
});

test('image addresses cannot reach other files, and odd ids are just not found', async () => {
  for (const url of ['/products/images/..%2F..%2Fpackage.json', '/products/images/nope.jpg', '/products/nope']) {
    assert.strictEqual((await store.call('GET', url)).status, 404, url);
  }
});

test('missing starter photos are restored, as after a switch to S3', async () => {
  await store.storage.delete(keyOf(await store.product('Stride Watch')));
  assert.strictEqual(await restoreStarterImages(store.db, store.storage), 1);
  assert.strictEqual(await restoreStarterImages(store.db, store.storage), 0);
});
