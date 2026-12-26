import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { money } from '../api.js';
import { withBase } from '../base.js';
import { CATEGORY_LABELS, ErrorNote, Loading, useApi } from '../components.jsx';
import { useStore } from '../state.jsx';

export default function ProductPage() {
  const { id } = useParams();
  const { data: p, error, isLoading } = useApi(`/products/${encodeURIComponent(id)}`);
  const { user, addToCart, notify } = useStore();
  const navigate = useNavigate();
  const [qty, setQty] = useState(1);
  const [isBusy, setBusy] = useState(false);

  if (isLoading) return <div className="wrap section"><Loading /></div>;
  if (error) return <div className="wrap section"><ErrorNote text={error} /></div>;

  async function handleAdd() {
    if (!user) return navigate(`/signin?next=/products/${p.id}`);
    setBusy(true);
    try {
      await addToCart(p.id, qty);
      notify(`${p.name} added to your cart`);
    } catch (e) {
      notify(e.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="wrap section product-page">
      <div className="product-photo card">
        <img src={withBase(p.imageUrl)} alt={p.name} width="640" height="640" />
      </div>
      <div className="product-info">
        <Link to={`/?category=${p.category}`} className="eyebrow">{CATEGORY_LABELS[p.category]}</Link>
        <h1>{p.name}</h1>
        <p className="lead">{p.description}</p>
        <div className="price big">{money(p.priceCents)}</div>
        <p className={p.stock > 0 ? 'stock ok' : 'stock warn'}>
          {p.stock > 0 ? `In stock · ${p.stock} left` : 'Sold out'}
        </p>
        {p.stock > 0 && (
          <div className="buy-row">
            <label className="qty">
              <span className="sr-only">Quantity</span>
              <select value={qty} onChange={(e) => setQty(Number(e.target.value))}>
                {Array.from({ length: Math.min(10, p.stock) }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{n}</option>)}
              </select>
            </label>
            <button className="btn" onClick={handleAdd} disabled={isBusy}>{isBusy ? 'Adding…' : 'Add to cart'}</button>
          </div>
        )}
        <ul className="perks">
          <li>Free shipping on orders over ₹4,999</li>
          <li>30-day free returns</li>
          <li>2-year AJ Mart warranty</li>
        </ul>
      </div>
    </section>
  );
}
