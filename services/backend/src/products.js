// The catalogue: browse, search, admin edits and product images.
const express = require('express');
const multer = require('multer');
const { HttpError, isUuid } = require('./http');
const { newKey, isValidKey, contentTypeFor, IMAGE_TYPES } = require('./storage');

const CATEGORIES = ['laptops', 'desktops', 'audio', 'gadgets', 'home-appliances', 'wearables'];
const MIN_PRICE = 1;
const MAX_PRICE = 10_000_000; // rupees
const MAX_STOCK = 100_000;
const MAX_SEARCH = 60;
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

const imageUrl = (key) => `/api/products/images/${key}`;

const publicProduct = (p) => ({
  id: p.id, name: p.name, description: p.description, category: p.category,
  price: p.price_cents / 100, priceCents: p.price_cents, stock: p.stock, imageUrl: imageUrl(p.image_key),
});

const number = (value) => (String(value ?? '').trim() === '' ? NaN : Number(value));

/** Checks the form fields. On an edit, fields that were not sent keep the values of the current product. */
function readFields(body = {}, current) {
  const value = {
    name: String(body.name ?? current?.name ?? '').trim(),
    description: String(body.description ?? current?.description ?? '').trim(),
    category: body.category ?? current?.category,
    priceCents: body.price === undefined && current ? current.price_cents : Math.round(number(body.price) * 100),
    stock: number(body.stock ?? current?.stock ?? 10),
  };
  const errors = [];
  if (value.name.length < 2 || value.name.length > 120) errors.push('Name must be 2 to 120 characters.');
  if (value.description.length < 5 || value.description.length > 2000) errors.push('Description must be 5 to 2000 characters.');
  if (!CATEGORIES.includes(value.category)) errors.push('Pick one of the categories.');
  if (!(value.priceCents >= MIN_PRICE * 100 && value.priceCents <= MAX_PRICE * 100)) {
    errors.push(`Price must be between ₹${MIN_PRICE} and ₹${MAX_PRICE.toLocaleString('en-IN')}.`);
  }
  if (!Number.isInteger(value.stock) || value.stock < 0 || value.stock > MAX_STOCK) errors.push(`Stock must be between 0 and ${MAX_STOCK}.`);
  return { value, errors };
}

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: MAX_IMAGE_BYTES, files: 1 } }).single('image');

/** Reads the form and its picture, turning upload problems into a 400. */
function productForm(req, res, next) {
  upload(req, res, (err) => {
    if (err instanceof multer.MulterError) {
      return next(new HttpError(400, err.code === 'LIMIT_FILE_SIZE' ? 'Image must be 5 MB or smaller.' : 'The upload could not be read.'));
    }
    next(err);
  });
}

const imageErrors = (file) => (file && !IMAGE_TYPES.includes(file.mimetype) ? ['Image must be JPG, PNG or WEBP.'] : []);

function productRoutes({ db, storage, guards }) {
  const router = express.Router();

  async function find(id) {
    const [row] = isUuid(id) ? await db.query('SELECT * FROM products WHERE id = $1', [id]) : [];
    if (!row) throw new HttpError(404, 'Product not found');
    return row;
  }

  /** The product no longer uses this picture. A failed delete only leaves an unused file behind. */
  const dropImage = (key) => storage.delete(key).catch((e) => console.error(`could not delete image ${key}:`, e.message));

  router.get('/products', async (req, res) => {
    const text = (v) => (typeof v === 'string' ? v.trim() : '');
    const search = text(req.query.q).slice(0, MAX_SEARCH).replace(/[\\%_]/g, '\\$&');
    const rows = await db.query(
      `SELECT * FROM products
       WHERE ($1 = '' OR category = $1) AND ($2 = '' OR name ILIKE '%' || $2 || '%' OR description ILIKE '%' || $2 || '%')
       ORDER BY name`,
      [text(req.query.category), search],
    );
    res.json(rows.map(publicProduct));
  });

  router.get('/products/categories', (_req, res) => res.json(CATEGORIES));

  router.get('/products/images/:key', async (req, res) => {
    const data = isValidKey(req.params.key) ? await storage.get(req.params.key) : null;
    if (!data) throw new HttpError(404, 'Not found');
    res.set({ 'Content-Type': contentTypeFor(req.params.key), 'Cache-Control': 'public, max-age=86400' }).send(data);
  });

  router.get('/products/:id', async (req, res) => res.json(publicProduct(await find(req.params.id))));

  router.post('/products', guards.admin, productForm, async (req, res) => {
    const { value, errors } = readFields(req.body);
    errors.push(...(req.file?.size ? imageErrors(req.file) : ['Choose an image.']));
    if (errors.length) throw new HttpError(400, errors);

    const key = newKey(req.file.mimetype);
    await storage.put(key, req.file.buffer);
    const [row] = await db.query(
      'INSERT INTO products (name, description, category, price_cents, stock, image_key) VALUES ($1, $2, $3, $4, $5, $6) RETURNING *',
      [value.name, value.description, value.category, value.priceCents, value.stock, key],
    );
    res.status(201).json(publicProduct(row));
  });

  router.patch('/products/:id', guards.admin, productForm, async (req, res) => {
    const old = await find(req.params.id);
    const { value, errors } = readFields(req.body, old);
    errors.push(...imageErrors(req.file));
    if (errors.length) throw new HttpError(400, errors);

    const newImage = req.file?.size ? newKey(req.file.mimetype) : null;
    if (newImage) await storage.put(newImage, req.file.buffer);
    // Stock is written only when it was sent, so renaming a product never undoes a sale made meanwhile.
    const [row] = await db.query(
      `UPDATE products SET name = $2, description = $3, category = $4, price_cents = $5,
         stock = COALESCE($6::int, stock), image_key = COALESCE($7, image_key)
       WHERE id = $1 RETURNING *`,
      [old.id, value.name, value.description, value.category, value.priceCents, req.body?.stock === undefined ? null : value.stock, newImage],
    );
    if (!row) throw new HttpError(404, 'Product not found');
    if (newImage) await dropImage(old.image_key);
    res.json(publicProduct(row));
  });

  router.delete('/products/:id', guards.admin, async (req, res) => {
    const { id } = await find(req.params.id);
    const [row] = await db.query('DELETE FROM products WHERE id = $1 RETURNING image_key', [id]);
    if (row) await dropImage(row.image_key);
    res.status(204).end();
  });

  return router;
}

module.exports = { productRoutes, imageUrl };
