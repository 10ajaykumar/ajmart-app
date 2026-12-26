// Puts the parts of the store together. The database, image storage and mailer are passed in, so tests can use their own.
const express = require('express');
const { HttpError, createGuards } = require('./http');
const { accountRoutes } = require('./accounts');
const { productRoutes } = require('./products');
const { cartRoutes } = require('./cart');
const { orderRoutes } = require('./orders');

function createApp({ db, storage, mailer, jwtSecret }) {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '20kb' }));

  app.get('/health', async (_req, res) => {
    const check = (name, probe) => probe().then(() => 'up', (e) => {
      console.error(`health: ${name} is down:`, e.message);
      return 'down';
    });
    const [database, images] = await Promise.all([check('database', () => db.query('SELECT 1')), check('images', () => storage.check())]);
    const isUp = database === 'up' && images === 'up';
    res.status(isUp ? 200 : 503).json({
      status: isUp ? 'up' : 'down', service: 'backend', version: process.env.APP_VERSION || 'local', database, images, imageStorage: storage.name,
      email: mailer.enabled ? 'on' : 'off', emailsSent: mailer.sent, emailsFailed: mailer.failed,
    });
  });

  const deps = { db, storage, mailer, jwtSecret, guards: createGuards(jwtSecret) };
  app.use(accountRoutes(deps), productRoutes(deps), cartRoutes(deps), orderRoutes(deps));

  app.use(() => { throw new HttpError(404, 'Not found'); });

  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, _next) => {
    if (err instanceof HttpError) return res.status(err.status).json({ errors: err.errors });
    // Body problems found by Express itself, such as broken JSON or a body that is too large.
    if (err.status >= 400 && err.status < 500) return res.status(err.status).json({ errors: ['The request could not be read.'] });
    console.error(`${req.method} ${req.path} failed:`, err);
    res.status(500).json({ errors: ['Something went wrong. Try again.'] });
  });

  return app;
}

module.exports = { createApp };
