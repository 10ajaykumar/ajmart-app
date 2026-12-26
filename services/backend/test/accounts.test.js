const { test, before, after } = require('node:test');
const assert = require('node:assert');
const { startStore, sign, PASSWORD } = require('./helpers');

let store;
before(async () => { store = await startStore(); });
after(() => store.close());

const register = (body) => store.call('POST', '/auth/register', { body });
const login = (body) => store.call('POST', '/auth/login', { body });

test('registers a customer, whatever role the request asks for', async () => {
  const res = await register({ email: 'Ana@Example.com', name: 'Ana', password: PASSWORD, role: 'admin' });
  assert.strictEqual(res.status, 201);
  assert.strictEqual(res.body.user.role, 'customer');
  assert.strictEqual(res.body.user.email, 'ana@example.com');
  assert.ok(!('hash' in res.body.user));
  const me = await store.call('GET', '/auth/me', { token: res.body.token });
  assert.strictEqual(me.body.name, 'Ana');
});

test('refuses bad details, a taken email and a wrong password', async () => {
  assert.strictEqual((await register({ email: 'nope', name: 'A', password: 'short' })).body.errors.length, 3);
  assert.strictEqual((await register({ email: 'x<victim@example.com>', name: 'Bea', password: PASSWORD })).status, 400);
  assert.strictEqual((await register({ email: 'b@example.com', name: 'Bea', password: PASSWORD })).status, 201);
  assert.strictEqual((await register({ email: 'B@example.com', name: 'Bea', password: PASSWORD })).status, 409);
  assert.strictEqual((await login({ email: 'b@example.com', password: 'wrongpass1' })).status, 401);
  assert.strictEqual((await login({ email: 'nobody@example.com', password: PASSWORD })).status, 401);
  assert.strictEqual((await login({ email: 'b@example.com', password: PASSWORD })).status, 200);
  assert.strictEqual((await store.call('POST', '/auth/login')).status, 400);
});

test('refuses forged, expired and unsigned tokens on every protected route', async () => {
  const claims = { sub: '1', role: 'admin' };
  const bad = [
    undefined,
    sign(claims, 'another-secret-another-secret-123'),
    sign(claims, undefined, { expiresIn: -10 }),
    sign(claims, undefined, { issuer: 'someone-else' }),
    sign(claims, '', { algorithm: 'none' }),
  ];
  for (const token of bad) {
    for (const url of ['/auth/me', '/cart', '/orders', '/orders/all', '/orders/stats', '/notifications']) {
      assert.strictEqual((await store.call('GET', url, { token })).status, 401, url);
    }
  }
});

test('broken JSON gets a 400, unknown addresses get a 404', async () => {
  const res = await store.call('POST', '/auth/login', { form: '{oops' });
  assert.strictEqual(res.status, 400);
  assert.strictEqual((await store.call('GET', '/nothing-here')).status, 404);
});

test('health reports the database, images and email', async () => {
  const { status, body } = await store.call('GET', '/health');
  assert.strictEqual(status, 200);
  assert.deepStrictEqual([body.service, body.database, body.images, body.email], ['backend', 'up', 'up', 'on']);
});
