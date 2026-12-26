// Builds the PDF invoice for one order. Uses only the built-in PDF fonts, so nothing has to be installed.
const PDFDocument = require('pdfkit');
const { TAX_PERCENT } = require('./checkout-rules');

const LEFT = 50;
const RIGHT = 545;
const BILL_X = 370;
const QTY_RIGHT = 350;
const PRICE_RIGHT = 470;
const LINE = 16;
const TOP = 60;
const PAGE_END = 750; // lowest table row
const FOOTER_Y = 782;
const REGULAR = 'Helvetica';
const BOLD = 'Helvetica-Bold';
const DATE = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: true,
});

/** "INV-" plus the first 8 characters of the order id, so the number is short and stable. */
const invoiceNumber = (order) => `INV-${order.id.slice(0, 8).toUpperCase()}`;

/** Paise as Indian rupees: 28118200 -> "Rs. 2,81,182.00". The built-in fonts have no ₹ sign. */
const rupees = (paise) =>
  `Rs. ${(paise / 100).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** The built-in fonts only cover Latin-1: anything else becomes "?". */
const safe = (s) => String(s ?? '').replace(/[^\x20-\x7E\xA0-\xFF]/gu, '?');

const clip = (s, max) => (s.length <= max ? s : `${s.slice(0, max - 1)}...`);

/** Splits text into lines that fit the width, at spaces where possible. */
function wrap(doc, s, width) {
  const lines = [''];
  for (const word of s.split(' ')) {
    const joined = lines.at(-1) ? `${lines.at(-1)} ${word}` : word;
    if (doc.widthOfString(joined) <= width) {
      lines[lines.length - 1] = joined;
      continue;
    }
    if (lines.at(-1)) lines.push('');
    for (const char of word) { // a single word can be wider than the column, such as a long email
      if (doc.widthOfString(lines.at(-1) + char) > width) lines.push('');
      lines[lines.length - 1] += char;
    }
  }
  return lines;
}

function draw(doc, order) {
  let y = TOP;
  const text = (font, size, x, s) => doc.font(font).fontSize(size).text(safe(s), x, y, { lineBreak: false, baseline: 'alphabetic' });
  const right = (font, size, edge, s) => text(font, size, edge - doc.font(font).fontSize(size).widthOfString(safe(s)), s);
  const rule = () => doc.lineWidth(0.6).moveTo(LEFT, y).lineTo(RIGHT, y).stroke();
  const newPage = () => { doc.addPage(); y = TOP; };
  const label = (name, value) => {
    text(BOLD, 10, LEFT, name);
    text(REGULAR, value.length > 30 ? 8 : 10, LEFT + 95, value);
    y += LINE;
  };
  const header = () => {
    text(BOLD, 10, LEFT, 'Item');
    right(BOLD, 10, QTY_RIGHT, 'Qty');
    right(BOLD, 10, PRICE_RIGHT, 'Unit price');
    right(BOLD, 10, RIGHT, 'Amount');
    y += 8;
    rule();
    y += LINE;
  };
  const total = (font, name, paise) => {
    right(font, 11, PRICE_RIGHT, name);
    right(font, 11, RIGHT, rupees(paise));
    y += LINE + 2;
  };

  text(BOLD, 22, LEFT, 'AJ Mart');
  right(BOLD, 16, RIGHT, 'TAX INVOICE');
  y += 18;
  text(REGULAR, 9, LEFT, 'Everyday tech, delivered.');
  y += 30;

  const blockTop = y;
  label('Invoice number', invoiceNumber(order));
  label('Order', order.id);
  label('Date', `${DATE.format(new Date(order.createdAt))} IST`);
  label('Payment', `Paid by card ending ${order.cardLast4}`);
  const labelsEnd = y;

  y = blockTop;
  const s = order.shipping;
  text(BOLD, 10, BILL_X, 'Bill to');
  y += LINE;
  for (const line of [s.fullName, s.address, `${s.city}, ${s.state} ${s.postalCode}`, s.country, order.userEmail]) {
    for (const part of wrap(doc.font(REGULAR).fontSize(10), safe(line), RIGHT - BILL_X)) {
      text(REGULAR, 10, BILL_X, part);
      y += LINE - 2;
    }
  }
  y = Math.max(y, labelsEnd) + 24;

  header();
  for (const l of order.lines) {
    if (y > PAGE_END - LINE) { newPage(); header(); }
    text(REGULAR, 10, LEFT, clip(l.name, 48));
    right(REGULAR, 10, QTY_RIGHT, String(l.quantity));
    right(REGULAR, 10, PRICE_RIGHT, rupees(l.priceCents));
    right(REGULAR, 10, RIGHT, rupees(l.priceCents * l.quantity));
    y += LINE + 2;
  }
  if (y > PAGE_END - 5 * LINE) newPage();
  rule();
  y += LINE + 4;
  total(REGULAR, 'Subtotal', order.subtotalCents);
  total(REGULAR, 'Shipping', order.shippingCents);
  total(REGULAR, `GST (${TAX_PERCENT}%)`, order.taxCents);
  y += 4;
  total(BOLD, 'Total paid', order.totalCents);

  y = FOOTER_Y;
  text(REGULAR, 8, LEFT, 'Thank you for shopping with AJ Mart. Prices are in Indian rupees; GST is added as shown above.');
  y += 12;
  text(REGULAR, 8, LEFT, 'This is a demonstration store: the payment was simulated and no goods will ship.');
}

function invoicePdf(order) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 0, info: { Title: `AJ Mart ${invoiceNumber(order)}` } });
    const chunks = [];
    doc.on('data', (c) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
    draw(doc, order);
    doc.end();
  });
}

module.exports = { invoicePdf, invoiceNumber, rupees, safe, wrap };
