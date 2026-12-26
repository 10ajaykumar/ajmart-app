const { createApp } = require('./app');
const { createDb, migrate } = require('./db');
const { storageFromEnv } = require('./storage');
const { createMailer } = require('./mailer');
const { seedAccounts } = require('./accounts');
const { seedProducts, restoreStarterImages } = require('./seed');
const { purgeOldCarts } = require('./cart');

const HOUR_MS = 60 * 60 * 1000;
const MIN_SECRET_LENGTH = 32;

function required(name) {
  const value = process.env[name];
  if (!value) throw new Error(`Missing required setting ${name}`);
  return value;
}

/** The database or S3 may still be starting: try again for about a minute. */
async function waitFor(label, fn, tries = 30) {
  for (let i = 1; i <= tries; i++) {
    try {
      return await fn();
    } catch (e) {
      console.log(`${label} not ready (${i}/${tries}): ${e.message}`);
      await new Promise((r) => setTimeout(r, 2000));
    }
  }
  throw new Error(`${label} never became ready`);
}

async function main() {
  const env = process.env;
  const jwtSecret = required('JWT_SECRET');
  if (jwtSecret.length < MIN_SECRET_LENGTH) throw new Error(`JWT_SECRET must be at least ${MIN_SECRET_LENGTH} characters`);
  const db = createDb(required('DATABASE_URL'));
  const storage = storageFromEnv();
  const mailer = createMailer();

  await waitFor('database', () => migrate(db));
  await waitFor(`image storage (${storage.name})`, () => storage.check());
  await seedAccounts(db, [
    { email: env.ADMIN_EMAIL, password: env.ADMIN_PASSWORD, name: 'Store Admin', role: 'admin' },
    { email: env.DEMO_USER_EMAIL, password: env.DEMO_USER_PASSWORD, name: 'Demo Shopper', role: 'customer' },
  ]);
  const added = await seedProducts(db, storage);
  const restored = await restoreStarterImages(db, storage);
  console.log(`starter products added: ${added}, starter images restored: ${restored}`);
  console.log(mailer.enabled ? `order emails on, via ${env.SMTP_HOST}` : 'order emails off: set SMTP_USER and SMTP_PASSWORD in .env');

  const cleanCarts = () => purgeOldCarts(db).catch((e) => console.error('could not remove old carts:', e.message));
  await cleanCarts();
  setInterval(cleanCarts, HOUR_MS).unref();

  const port = Number(env.PORT || 4000);
  const server = createApp({ db, storage, mailer, jwtSecret }).listen(port, (err) => {
    if (err) throw err;
    console.log(`backend listening on ${port}, images in ${storage.name}`);
  });

  // Finish the requests in progress before stopping.
  const stop = () => server.close(() => db.close().then(() => process.exit(0)));
  process.on('SIGTERM', stop);
  process.on('SIGINT', stop);
}

main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
