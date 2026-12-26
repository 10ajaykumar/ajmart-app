// One small fetch wrapper for every backend call. All APIs are on the same origin under /api.
import { BASE, storageKey, withBase } from './base.js';

const TOKEN_KEY = storageKey(BASE, 'ajmart.token');

export const tokenStore = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (t) => (t ? localStorage.setItem(TOKEN_KEY, t) : localStorage.removeItem(TOKEN_KEY)),
};

export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export function errorText(body, status) {
  const list = body?.errors ?? body?.detail;
  if (Array.isArray(list) && list.length) {
    return list.map((e) => (typeof e === 'string' ? e : e.msg || 'Invalid value')).join(' ');
  }
  if (typeof list === 'string') return list;
  if (status === 429) return 'Too many attempts. Wait a few seconds and try again.';
  if (status === 401) return 'Please sign in again.';
  if (status >= 500) return 'The service is not available right now. Try again in a moment.';
  return 'Something went wrong.';
}

export async function api(path, { method = 'GET', body, form } = {}) {
  const headers = {};
  const token = tokenStore.get();
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';

  let res;
  try {
    res = await fetch(withBase(`/api${path}`), { method, headers, body: form ?? (body !== undefined ? JSON.stringify(body) : undefined) });
  } catch {
    throw new ApiError(0, 'Cannot reach the store. Check your connection.');
  }
  if (res.status === 204) return null;
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(res.status, errorText(data, res.status));
  return data;
}

/** Downloads the PDF invoice of an order (owner or admin only) and saves it with the server's file name. */
export async function downloadInvoice(orderId) {
  const token = tokenStore.get();
  let res;
  try {
    res = await fetch(withBase(`/api/orders/${encodeURIComponent(orderId)}/invoice`), { headers: token ? { Authorization: `Bearer ${token}` } : {} });
  } catch {
    throw new ApiError(0, 'Cannot reach the store. Check your connection.');
  }
  if (!res.ok) {
    const data = await res.json().catch(() => null);
    throw new ApiError(res.status, res.status === 404 ? 'That invoice was not found.' : errorText(data, res.status));
  }
  const blob = await res.blob();
  // Programs such as Internet Download Manager take the file and leave the page an empty reply.
  if (!blob.size) throw new ApiError(res.status, 'Your download manager took over this file. Look for the invoice there.');
  const match = /filename="?([^";]+)"?/.exec(res.headers.get('Content-Disposition') || '');
  const url = URL.createObjectURL(blob);
  const link = Object.assign(document.createElement('a'), { href: url, download: match ? match[1] : `AJMart-invoice-${orderId.slice(0, 8)}.pdf` });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Indian rupees from paise, with Indian digit grouping: 129990000 -> ₹12,99,900. Paise show only when present. */
export const money = (paise) => {
  const value = paise || 0;
  const digits = value % 100 === 0 ? 0 : 2;
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: digits, maximumFractionDigits: digits }).format(value / 100);
};
