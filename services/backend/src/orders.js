// Checkout, order history, invoices, and the admin order pages.
const express = require('express');
const { HttpError, isUuid } = require('./http');
const { totals, readCheckout, charge } = require('./checkout-rules');
const { invoicePdf, invoiceNumber } = require('./invoice');

const MAX_LIST = 200;
const MAX_ACTIVITY = 100;
const TOP_PRODUCTS = 5;

const SELECT_ORDERS = `
  SELECT o.*, (SELECT json_agg(json_build_object('productId', l.product_id, 'name', l.name,
                 'priceCents', l.price_cents, 'quantity', l.quantity) ORDER BY l.id)
               FROM order_lines l WHERE l.order_id = o.id) AS lines
  FROM orders o`;

// Postgres returns BIGINT as text, so amounts go through Number().
const toOrder = (r) => ({
  id: r.id,
  userId: String(r.user_id),
  userEmail: r.user_email,
  status: r.status,
  shipping: {
    fullName: r.full_name, address: r.address, city: r.city, state: r.state, postalCode: r.postal_code, country: r.country,
  },
  cardLast4: r.card_last4,
  subtotalCents: Number(r.subtotal_cents),
  shippingCents: Number(r.shipping_cents),
  taxCents: Number(r.tax_cents),
  totalCents: Number(r.total_cents),
  createdAt: r.created_at,
  lines: r.lines ?? [],
});

/** The details the "order confirmed" email needs. */
const toEvent = (o) => ({
  type: 'order.placed',
  orderId: o.id,
  invoiceNumber: invoiceNumber(o),
  email: o.userEmail,
  name: o.shipping.fullName,
  city: `${o.shipping.city}, ${o.shipping.state} ${o.shipping.postalCode}`,
  subtotalCents: o.subtotalCents,
  shippingCents: o.shippingCents,
  taxCents: o.taxCents,
  totalCents: o.totalCents,
  lines: o.lines,
  cardLast4: o.cardLast4,
});

/** Hides most of the address, so the admin feed never shows a full email. */
function mask(email) {
  const [name, domain] = String(email ?? '').split('@');
  return domain ? `${name.slice(0, 1)}***@${domain}` : 'a customer';
}

/** Takes the stock for every line. Throws a 409 naming each product that has too little left. */
async function takeStock(query, lines) {
  const problems = [];
  for (const l of lines) {
    const [taken] = await query('UPDATE products SET stock = stock - $2 WHERE id = $1 AND stock >= $2 RETURNING id', [l.productId, l.quantity]);
    if (taken) continue;
    const [p] = await query('SELECT name, stock FROM products WHERE id = $1', [l.productId]);
    problems.push(p ? `Only ${p.stock} left of ${p.name}.` : 'A product in your cart is no longer sold.');
  }
  if (problems.length) throw new HttpError(409, problems);
}

async function saveOrder(query, user, shipping, cardLast4, t, lines) {
  const [{ id }] = await query(
    `INSERT INTO orders (user_id, user_email, status, full_name, address, city, state, postal_code, country,
       card_last4, subtotal_cents, shipping_cents, tax_cents, total_cents)
     VALUES ($1, $2, 'PAID', $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13) RETURNING id`,
    [user.id, user.email, shipping.fullName, shipping.address, shipping.city, shipping.state, shipping.postalCode, shipping.country,
      cardLast4, t.subtotalCents, t.shippingCents, t.taxCents, t.totalCents],
  );
  for (const l of lines) {
    await query('INSERT INTO order_lines (order_id, product_id, name, price_cents, quantity) VALUES ($1, $2, $3, $4, $5)',
      [id, l.productId, l.name, l.priceCents, l.quantity]);
  }
  const [row] = await query(`${SELECT_ORDERS} WHERE o.id = $1`, [id]);
  return toOrder(row);
}

/**
 * Stock, payment, order and cart change together in one transaction. If anything fails, such as a declined card,
 * nothing is saved and the stock is untouched. Prices come from the cart table, never from the browser.
 */
function checkout(db, user, { shipping, card }) {
  return db.tx(async (query) => {
    // FOR UPDATE makes a double click wait here; the second request then finds an empty cart.
    // The fixed order stops two checkouts from locking the same products in opposite orders.
    const rows = await query('SELECT * FROM cart_items WHERE user_id = $1 ORDER BY product_id FOR UPDATE', [user.id]);
    if (!rows.length) throw new HttpError(400, 'Your cart is empty.');
    const lines = rows.map((r) => ({ productId: r.product_id, name: r.name, priceCents: r.price_cents, quantity: r.quantity }));

    await takeStock(query, lines);
    const last4 = charge(card);
    const order = await saveOrder(query, user, shipping, last4, totals(lines), lines);
    await query('DELETE FROM cart_items WHERE user_id = $1', [user.id]);
    return order;
  });
}

function orderRoutes({ db, guards, mailer }) {
  const router = express.Router();

  router.post('/orders/checkout', guards.signedIn, async (req, res) => {
    const order = await checkout(db, req.user, readCheckout(req.body));
    res.status(201).json(order);
    // After the reply: a slow mail server never delays the shopper. send() logs its own failures and never throws.
    mailer.send(toEvent(order));
  });

  router.get('/orders', guards.signedIn, async (req, res) => {
    const rows = await db.query(`${SELECT_ORDERS} WHERE o.user_id = $1 ORDER BY o.created_at DESC LIMIT ${MAX_LIST}`, [req.user.id]);
    res.json(rows.map(toOrder));
  });

  router.get('/orders/all', guards.admin, async (_req, res) => {
    const rows = await db.query(`${SELECT_ORDERS} ORDER BY o.created_at DESC LIMIT ${MAX_LIST}`);
    res.json(rows.map(toOrder));
  });

  router.get('/orders/stats', guards.admin, async (_req, res) => {
    const [sum] = await db.query(
      'SELECT count(*)::int AS orders, COALESCE(sum(total_cents), 0) AS revenue, count(DISTINCT user_id)::int AS customers FROM orders');
    const top = await db.query(
      `SELECT name, sum(quantity)::int AS units, sum(quantity::bigint * price_cents) AS revenue
       FROM order_lines GROUP BY name ORDER BY revenue DESC LIMIT ${TOP_PRODUCTS}`);
    res.json({
      orders: sum.orders,
      revenueCents: Number(sum.revenue),
      customers: sum.customers,
      topProducts: top.map((t) => ({ name: t.name, units: t.units, revenueCents: Number(t.revenue) })),
    });
  });

  router.get('/orders/:id/invoice', guards.signedIn, async (req, res) => {
    const [row] = isUuid(req.params.id) ? await db.query(`${SELECT_ORDERS} WHERE o.id = $1`, [req.params.id]) : [];
    // Someone else's order gives the same "not found", so order ids cannot be probed.
    if (!row || (req.user.role !== 'admin' && row.user_id !== req.user.id)) throw new HttpError(404, 'That invoice was not found.');
    const order = toOrder(row);
    res.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': `inline; filename="AJMart-${invoiceNumber(order)}.pdf"`,
      'Cache-Control': 'no-store',
    }).send(await invoicePdf(order));
  });

  // The admin activity feed is read from the orders table, so it survives restarts.
  router.get('/notifications', guards.admin, async (_req, res) => {
    const rows = await db.query(
      `SELECT o.id, o.user_email, o.total_cents, o.created_at, (SELECT count(*)::int FROM order_lines l WHERE l.order_id = o.id) AS items
       FROM orders o ORDER BY o.created_at DESC LIMIT ${MAX_ACTIVITY}`);
    res.json(rows.map((r) => {
      const total = (Number(r.total_cents) / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 });
      return {
        id: r.id,
        type: 'order.placed',
        at: r.created_at,
        message: `New order ${r.id.slice(0, 8)} for ₹${total} (${r.items} item${r.items === 1 ? '' : 's'}) from ${mask(r.user_email)}`,
      };
    }));
  });

  return router;
}

module.exports = { orderRoutes, mask };
