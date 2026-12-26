// Small shared pieces used by several pages.
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, downloadInvoice, money } from './api.js';
import { withBase } from './base.js';

export const LOGO_URL = `${import.meta.env.BASE_URL}logo.png`;

/** The store logo: public/logo.png when present, otherwise the AJ text mark. */
export function BrandMark() {
  const [missing, setMissing] = useState(false);
  if (missing) return <span className="brand-mark">AJ</span>;
  return <img className="brand-logo" src={LOGO_URL} alt="" onError={() => setMissing(true)} />;
}

export const CATEGORY_LABELS = {
  laptops: 'Laptops',
  desktops: 'Desktops',
  audio: 'Audio',
  gadgets: 'Gadgets',
  'home-appliances': 'Home appliances',
  wearables: 'Wearables',
};

/** Loads a path from the API and tracks loading and error state. */
export function useApi(path) {
  const [state, setState] = useState({ data: null, error: null, isLoading: true });
  const [version, setVersion] = useState(0);
  useEffect(() => {
    let alive = true;
    setState((s) => ({ ...s, isLoading: true }));
    api(path)
      .then((data) => alive && setState({ data, error: null, isLoading: false }))
      .catch((e) => alive && setState({ data: null, error: e.message, isLoading: false }));
    return () => {
      alive = false;
    };
  }, [path, version]);
  return { ...state, reload: () => setVersion((v) => v + 1) };
}

export function ProductCard({ product }) {
  return (
    <Link to={`/products/${product.id}`} className="card product-card">
      <div className="product-media">
        <img src={withBase(product.imageUrl)} alt={product.name} width="640" height="640" loading="lazy" />
        {product.stock === 0 && <span className="chip warn">Sold out</span>}
      </div>
      <div className="product-body">
        <span className="eyebrow">{CATEGORY_LABELS[product.category] ?? product.category}</span>
        <h3>{product.name}</h3>
        <span className="price">{money(product.priceCents)}</span>
      </div>
    </Link>
  );
}

export function Loading({ label = 'Loading…' }) {
  return <div className="loading" role="status"><span className="spinner" aria-hidden="true" />{label}</div>;
}

export function ErrorNote({ text, onRetry }) {
  return (
    <div className="alert" role="alert">
      {text}
      {onRetry && <button className="btn ghost small" onClick={onRetry}>Try again</button>}
    </div>
  );
}

export function InvoiceButton({ orderId, className = 'btn ghost small' }) {
  const [state, setState] = useState({ isBusy: false, error: '' });
  async function handleClick(e) {
    e.preventDefault();
    setState({ isBusy: true, error: '' });
    try {
      await downloadInvoice(orderId);
      setState({ isBusy: false, error: '' });
    } catch (err) {
      setState({ isBusy: false, error: err.message });
    }
  }
  return (
    <>
      <button type="button" className={className} onClick={handleClick} disabled={state.isBusy}>
        {state.isBusy ? 'Preparing…' : 'Download invoice (PDF)'}
      </button>
      {state.error && <span className="field-error small" role="alert">{state.error}</span>}
    </>
  );
}

export function OrderList({ orders, showCustomer = false }) {
  if (!orders.length) return <p className="muted">No orders yet.</p>;
  return (
    <div className="orders">
      {orders.map((o) => (
        <details key={o.id} className="order">
          <summary>
            <span className="mono">#{o.id.slice(0, 8)}</span>
            <span>{new Date(o.createdAt).toLocaleString()}</span>
            {showCustomer && <span className="muted">{o.userEmail}</span>}
            <span className="chip ok">{o.status}</span>
            <strong>{money(o.totalCents)}</strong>
          </summary>
          <table>
            <tbody>
              {o.lines.map((l) => (
                <tr key={l.productId}>
                  <td>{l.name}</td>
                  <td>× {l.quantity}</td>
                  <td className="num">{money(l.priceCents * l.quantity)}</td>
                </tr>
              ))}
              <tr className="muted"><td>Shipping</td><td /><td className="num">{money(o.shippingCents)}</td></tr>
              <tr className="muted"><td>GST (18%)</td><td /><td className="num">{money(o.taxCents)}</td></tr>
            </tbody>
          </table>
          <div className="order-foot">
            <p className="muted small">Ship to {o.shipping.fullName}, {o.shipping.city}, {o.shipping.country} · Card ending {o.cardLast4}</p>
            <InvoiceButton orderId={o.id} />
          </div>
        </details>
      ))}
    </div>
  );
}
