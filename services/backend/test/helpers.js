// Runs the real app against an in-process Postgres (PGlite) and a temporary image folder.
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const jwt = require('jsonwebtoken');
const { PGlite } = require('@electric-sql/pglite');
const { createApp } = require('../src/app');
const { migrate } = require('../src/db');
const { localStorage } = require('../src/storage');
const { seedProducts } = require('../src/seed');
const { seedAccounts } = require('../src/accounts');

const SECRET = 'test-secret-that-is-at-least-32-characters';
const PASSWORD = 'longenough1';

function testDb(pg) {
  const rows = (client) => async (sql, params) => (await client.query(sql, params)).rows;
  return { query: rows(pg), exec: (sql) => pg.exec(sql), tx: (fn) => pg.transaction((t) => fn(rows(t))) };
}

/** Starts a seeded store for one test file. Call close() when done. */
async function startStore() {
  const pg = new PGlite();
  const db = testDb(pg);
  const folder = await fs.mkdtemp(path.join(os.tmpdir(), 'ajmart-lite-'));
  const storage = localStorage(folder);
  await migrate(db);
  await seedProducts(db, storage);
  await seedAccounts(db, [{ email: 'admin@test.dev', password: PASSWORD, name: 'Admin', role: 'admin' }]);

  const emails = [];
  const mailer = { enabled: true, sent: 0, failed: 0, send: async (event) => { emails.push(event); return true; } };
  const server = createApp({ db, storage, mailer, jwtSecret: SECRET }).listen(0);
  await new Promise((r) => server.once('listening', r));
  const base = `http://127.0.0.1:${server.address().port}`;

  /** Sends JSON (body) or a form and returns { status, body, headers }. */
  async function call(method, url, { token, body, form } = {}) {
    const headers = { ...(token && { authorization: `Bearer ${token}` }), ...(body !== undefined && { 'content-type': 'application/json' }) };
    const res = await fetch(base + url, { method, headers, body: form ?? (body === undefined ? undefined : JSON.stringify(body)) });
    const raw = Buffer.from(await res.arrayBuffer());
    const isJson = (res.headers.get('content-type') || '').includes('json');
    return { status: res.status, headers: res.headers, body: isJson ? JSON.parse(raw) : raw };
  }

  let shoppers = 0;
  return {
    db, storage, emails, call,
    async shopper() {
      shoppers += 1;
      const res = await call('POST', '/auth/register', { body: { email: `s${shoppers}@example.com`, name: 'Dana Lee', password: PASSWORD } });
      return res.body.token;
    },
    admin: async () => (await call('POST', '/auth/login', { body: { email: 'admin@test.dev', password: PASSWORD } })).body.token,
    product: async (name) => (await call('GET', '/products')).body.find((p) => p.name === name),
    async close() {
      server.closeAllConnections();
      await new Promise((r) => server.close(r));
      await pg.close();
      await fs.rm(folder, { recursive: true, force: true });
    },
  };
}

const sign = (claims, secret = SECRET, options = {}) => jwt.sign(claims, secret, { issuer: 'ajmart-lite', expiresIn: '1h', ...options });

module.exports = { startStore, sign, SECRET, PASSWORD };
