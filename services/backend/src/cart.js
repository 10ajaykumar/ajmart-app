// One cart per shopper, stored in Postgres.
const express = require('express');
const { HttpError, isUuid } = require('./http');
const { imageUrl } = require('./products');

const MAX_QUANTITY = 20;
const CART_DAYS = 7;

/** Removes carts that nobody touched for a week. */
const purgeOldCarts = (db) =>
  db.query(
    `DELETE FROM cart_items WHERE user_id IN
       (SELECT user_id FROM cart_items GROUP BY user_id HAVING max(updated_at) < now() - make_interval(days => $1))`,
    [CART_DAYS],
  );

function cartRoutes({ db, guards }) {
  const router = express.Router();
  router.use('/cart', guards.signedIn);

  async function sendCart(req, res) {
    const rows = await db.query('SELECT * FROM cart_items WHERE user_id = $1 ORDER BY name', [req.user.id]);
    const items = rows.map((r) => ({
      productId: r.product_id, name: r.name, priceCents: r.price_cents, imageUrl: imageUrl(r.image_key), quantity: r.quantity,
    }));
    res.json({
      items,
      units: items.reduce((n, i) => n + i.quantity, 0),
      subtotalCents: items.reduce((n, i) => n + i.priceCents * i.quantity, 0),
    });
  }

  /** Re-reads the product, so the cart always holds its current name and price. */
  async function save(userId, productId, quantity) {
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > MAX_QUANTITY) {
      throw new HttpError(400, `Quantity must be between 1 and ${MAX_QUANTITY}.`);
    }
    const [p] = isUuid(productId) ? await db.query('SELECT * FROM products WHERE id = $1', [productId]) : [];
    if (!p) throw new HttpError(404, 'That product no longer exists.');
    if (quantity > p.stock) throw new HttpError(409, 'Not enough stock for that quantity.');
    await db.query(
      `INSERT INTO cart_items (user_id, product_id, name, price_cents, image_key, quantity) VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (user_id, product_id) DO UPDATE SET name = EXCLUDED.name, price_cents = EXCLUDED.price_cents,
         image_key = EXCLUDED.image_key, quantity = EXCLUDED.quantity, updated_at = now()`,
      [userId, p.id, p.name, p.price_cents, p.image_key, quantity],
    );
  }

  async function remove(userId, productId) {
    if (!isUuid(productId)) return;
    await db.query('DELETE FROM cart_items WHERE user_id = $1 AND product_id = $2', [userId, productId]);
    // Using the cart restarts its 7 days, also for the items that stay.
    await db.query('UPDATE cart_items SET updated_at = now() WHERE user_id = $1', [userId]);
  }

  router.get('/cart', sendCart);

  router.post('/cart/items', async (req, res) => {
    const { productId, quantity = 1 } = req.body ?? {};
    if (!productId) throw new HttpError(400, 'Send a productId and a quantity.');
    if (!Number.isInteger(quantity)) throw new HttpError(400, `Quantity must be between 1 and ${MAX_QUANTITY}.`);
    const [current] = isUuid(productId)
      ? await db.query('SELECT quantity FROM cart_items WHERE user_id = $1 AND product_id = $2', [req.user.id, productId])
      : [];
    await save(req.user.id, productId, (current?.quantity ?? 0) + (quantity || 1));
    await sendCart(req, res);
  });

  router.patch('/cart/items/:productId', async (req, res) => {
    const quantity = req.body?.quantity;
    if (quantity === undefined) throw new HttpError(400, 'Send a quantity.');
    if (quantity === 0) await remove(req.user.id, req.params.productId);
    else await save(req.user.id, req.params.productId, quantity);
    await sendCart(req, res);
  });

  router.delete('/cart/items/:productId', async (req, res) => {
    await remove(req.user.id, req.params.productId);
    await sendCart(req, res);
  });

  router.delete('/cart', async (req, res) => {
    await db.query('DELETE FROM cart_items WHERE user_id = $1', [req.user.id]);
    res.status(204).end();
  });

  return router;
}

module.exports = { cartRoutes, purgeOldCarts };
