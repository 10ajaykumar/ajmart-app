// The 18 starter products and their photos (free licences, see starter_images/CREDITS.md).
const fs = require('node:fs/promises');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { newKey } = require('./storage');

const PHOTOS = path.join(__dirname, '..', 'starter_images');

// name, category, price in paise (₹1 = 100 paise), description, stock
const CATALOG = [
  ["NovaBook Air 14", "laptops", 6499000, "14-inch thin and light laptop with 16 GB RAM, 512 GB SSD and an all-day battery.", 15],
  ["NovaBook Pro 16", "laptops", 12999000, "16-inch performance laptop with a 120 Hz display, 32 GB RAM and 1 TB SSD.", 8],
  ["Flex 2-in-1 13", "laptops", 5499000, "Touch-screen laptop that folds into a tablet, with a pen in the box.", 12],
  ["Titan Tower Gaming PC", "desktops", 8999000, "Gaming desktop with an RTX graphics card, liquid cooling and RGB lighting.", 6],
  ["Studio All-in-One 24", "desktops", 7499000, "24-inch all-in-one PC with a 4K screen, webcam and speakers built in.", 9],
  ["Cube Mini PC", "desktops", 3499000, "Palm-sized desktop for home and office with Wi-Fi 6 and three displays.", 20],
  ["Orbit Buds Pro", "audio", 499900, "True wireless earbuds with active noise cancelling and 30 hours of battery.", 60],
  ["Halo Over-Ear", "audio", 799900, "Soft memory-foam headphones tuned for long listening sessions.", 35],
  ["Pebble Speaker", "audio", 299900, "A pocket speaker that is waterproof, loud and lasts all weekend.", 50],
  ["Keys Mechanical 75", "gadgets", 549900, "Compact 75% mechanical keyboard with hot-swap switches.", 40],
  ["Glide Mouse", "gadgets", 179900, "Quiet wireless mouse with a silent scroll wheel and 3 devices.", 70],
  ["Charge Cube 65W", "gadgets", 229900, "Fold-flat 65W charger with two USB-C ports and one USB-A.", 4],
  ["Breeze Air Purifier", "home-appliances", 1299000, "HEPA air purifier for rooms up to 400 sq ft, with a live air-quality ring.", 18],
  ["Brew Smart Kettle", "home-appliances", 249900, "1.7-litre kettle with temperature presets and keep-warm.", 45],
  ["Chef Mixer Grinder", "home-appliances", 449900, "750W mixer grinder with three stainless steel jars.", 30],
  ["Sweep Robot Vacuum", "home-appliances", 1999000, "Robot vacuum and mop with app control and auto-recharge.", 3],
  ["Pulse Band 4", "wearables", 299900, "Fitness band with heart rate, sleep tracking and 14-day battery.", 80],
  ["Stride Watch", "wearables", 1499900, "GPS smartwatch with an always-on display and contactless pay.", 25],
];

// Photo files are named after the md5 of the product name.
const photoFor = (name) => fs.readFile(path.join(PHOTOS, `${createHash('md5').update(name).digest('hex')}.jpg`));

/** Fills an empty catalogue. Returns the number of products added. */
async function seedProducts(db, storage) {
  const [{ n }] = await db.query('SELECT count(*)::int AS n FROM products');
  if (n > 0) return 0;
  const rows = [];
  for (const [name, category, price, description, stock] of CATALOG) {
    const key = newKey('image/jpeg');
    await storage.put(key, await photoFor(name));
    rows.push([name, category, price, description, stock, key]);
  }
  // One transaction, so a crash half way never leaves a partly filled catalogue.
  await db.tx(async (query) => {
    for (const row of rows) {
      await query('INSERT INTO products (name, category, price_cents, description, stock, image_key) VALUES ($1, $2, $3, $4, $5, $6)', row);
    }
  });
  return rows.length;
}

/** After switching IMAGE_STORAGE, copies the starter photos the new store lacks. Admin uploads must be copied by hand. */
async function restoreStarterImages(db, storage) {
  const names = CATALOG.map(([name]) => name);
  let restored = 0;
  for (const p of await db.query('SELECT name, image_key FROM products WHERE name = ANY($1)', [names])) {
    if ((await storage.get(p.image_key)) === null && p.image_key.endsWith('.jpg')) {
      await storage.put(p.image_key, await photoFor(p.name));
      restored += 1;
    }
  }
  return restored;
}

module.exports = { CATALOG, seedProducts, restoreStarterImages };
