// Sends the "order confirmed" email to the customer.
// Email is on only when SMTP_HOST, SMTP_USER and SMTP_PASSWORD are all set (for Gmail: an app password).
// When it is off, the order still goes through and the admin feed still updates.
const nodemailer = require('nodemailer');

const rupees = (paise) =>
  '₹' + (Number(paise) / 100).toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 });

const escapeHtml = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

function mailSettings(env = process.env) {
  const host = (env.SMTP_HOST || '').trim();
  const user = (env.SMTP_USER || '').trim();
  const pass = env.SMTP_PASSWORD || '';
  if (!host || !user || !pass) return null;
  const port = Number(env.SMTP_PORT || 587);
  return {
    transport: {
      host,
      port,
      secure: env.SMTP_SECURE ? env.SMTP_SECURE === 'true' : port === 465,
      auth: { user, pass: pass.replace(/\s+/g, '') }, // Google shows app passwords in groups of 4; spaces are dropped
    },
    from: env.MAIL_FROM || `AJ Mart <${user}>`,
    storeUrl: (env.STORE_URL || 'http://localhost:8080').replace(/\/$/, ''),
  };
}

/** Builds the email for an order.placed event, or null when the event has no address to send to. */
function orderEmail(event, { from, storeUrl }) {
  if (!event || event.type !== 'order.placed' || !event.email || !event.orderId) return null;
  const lines = Array.isArray(event.lines) ? event.lines : [];
  const name = event.name || 'there';
  const ref = event.invoiceNumber || event.orderId.slice(0, 8);
  const accountUrl = `${storeUrl}/account`;
  const totals = [
    ['Subtotal', event.subtotalCents],
    ['Shipping', event.shippingCents],
    ['GST (18%)', event.taxCents],
  ].filter(([, v]) => v !== undefined);

  const text = [
    `Hi ${name},`,
    '',
    `Thank you for your order. Your payment was received and order ${ref} is confirmed.`,
    '',
    ...lines.map((l) => `- ${l.name} x ${l.quantity}: ${rupees(l.priceCents * l.quantity)}`),
    '',
    ...totals.map(([k, v]) => `${k}: ${v === 0 && k === 'Shipping' ? 'Free' : rupees(v)}`),
    `Total paid: ${rupees(event.totalCents)}`,
    event.cardLast4 ? `Paid by card ending ${event.cardLast4}` : '',
    event.city ? `Delivering to: ${event.city}` : '',
    '',
    `Download your invoice any time from My account: ${accountUrl}`,
    '',
    'AJ Mart - Shop Smart. Live Better.',
    'This is a demonstration store: the payment was simulated and no goods will ship.',
  ].filter((l, i, all) => l !== '' || all[i - 1] !== '').join('\n');

  const row = (k, v, strong) =>
    `<tr><td style="padding:4px 0;color:#55526a">${escapeHtml(k)}</td><td style="padding:4px 0;text-align:right;${strong ? 'font-weight:700;color:#14121f' : ''}">${escapeHtml(v)}</td></tr>`;
  const html = `<!doctype html><html><body style="margin:0;background:#f7f5f0;font-family:Segoe UI,Arial,sans-serif;color:#14121f">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="padding:24px 0"><tr><td align="center">
<table role="presentation" width="560" cellpadding="0" cellspacing="0" style="max-width:560px;background:#fff;border:1px solid #e7e3da;border-radius:14px">
<tr><td style="padding:22px 28px;background:#14121f;border-radius:14px 14px 0 0;color:#fff;font-size:20px;font-weight:800">AJ Mart</td></tr>
<tr><td style="padding:24px 28px">
<h1 style="margin:0 0 8px;font-size:22px">Order confirmed</h1>
<p style="margin:0 0 18px;color:#55526a">Hi ${escapeHtml(name)}, thank you for your order. Your payment was received and order <strong>${escapeHtml(ref)}</strong> is confirmed.</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-top:1px solid #e7e3da;border-bottom:1px solid #e7e3da;margin-bottom:12px">
${lines.map((l) => row(`${l.name} × ${l.quantity}`, rupees(l.priceCents * l.quantity))).join('\n')}
</table>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0">
${totals.map(([k, v]) => row(k, v === 0 && k === 'Shipping' ? 'Free' : rupees(v))).join('\n')}
${row('Total paid', rupees(event.totalCents), true)}
</table>
<p style="margin:18px 0 0;color:#55526a;font-size:14px">${event.cardLast4 ? `Paid by card ending ${escapeHtml(event.cardLast4)}. ` : ''}${event.city ? `Delivering to ${escapeHtml(event.city)}.` : ''}</p>
<p style="margin:22px 0 0"><a href="${escapeHtml(accountUrl)}" style="display:inline-block;padding:11px 20px;border-radius:999px;background:#5b4bf5;color:#fff;text-decoration:none;font-weight:700">View order and download invoice</a></p>
</td></tr>
<tr><td style="padding:16px 28px;border-top:1px solid #e7e3da;color:#8a8799;font-size:12px">AJ Mart - Shop Smart. Live Better. This is a demonstration store: the payment was simulated and no goods will ship.</td></tr>
</table></td></tr></table></body></html>`;

  return { from, to: event.email, subject: `Order confirmed: ${ref} (${rupees(event.totalCents)})`, text, html };
}

/** Returns { enabled, send(event) }. Sending never throws: a mail problem must not lose the order event. */
function createMailer(env = process.env, transportFactory = nodemailer.createTransport) {
  const settings = mailSettings(env);
  if (!settings) return { enabled: false, sent: 0, failed: 0, send: async () => false };
  const transport = transportFactory(settings.transport);
  const mailer = {
    enabled: true,
    sent: 0,
    failed: 0,
    async send(event) {
      const message = orderEmail(event, settings);
      if (!message) return false;
      try {
        await transport.sendMail(message);
        mailer.sent += 1;
        console.log(`order email sent for ${event.orderId}`);
        return true;
      } catch (e) {
        mailer.failed += 1;
        console.error(`order email for ${event.orderId} failed: ${e.message}`);
        return false;
      }
    },
  };
  return mailer;
}

module.exports = { createMailer, orderEmail, mailSettings, rupees, escapeHtml };
