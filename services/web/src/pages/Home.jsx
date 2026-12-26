import { Link, useSearchParams } from 'react-router-dom';
import { CATEGORY_LABELS, ErrorNote, Loading, ProductCard, useApi } from '../components.jsx';

export default function Home() {
  const [params, setParams] = useSearchParams();
  const category = params.get('category') || '';
  const q = params.get('q') || '';
  const query = new URLSearchParams({ ...(category && { category }), ...(q && { q }) }).toString();
  const { data, error, isLoading, reload } = useApi(`/products${query ? `?${query}` : ''}`);
  const featured = !category && !q;

  return (
    <>
      {featured && (
        <section className="hero">
          <div className="wrap hero-grid">
            <div className="hero-copy">
              <span className="eyebrow light">Shop Smart. Live Better. · Free shipping over ₹4,999</span>
              <h1>Tech that keeps up with your day.</h1>
              <p>Laptops, desktops, audio, gadgets and home appliances, picked for people who move fast. Delivered across India.</p>
              <div className="hero-actions">
                <a href="#shop" className="btn" onClick={(e) => { e.preventDefault(); document.getElementById('shop')?.scrollIntoView(); }}>Shop the collection</a>
                <Link to="/?category=laptops" className="btn ghost-light">Explore laptops</Link>
              </div>
            </div>
            <div className="hero-stats" aria-label="Store highlights">
              <div><strong>30-day</strong><span>free returns</span></div>
              <div><strong>2-year</strong><span>warranty</span></div>
              <div><strong>4.8★</strong><span>average rating</span></div>
            </div>
          </div>
        </section>
      )}

      <section id="shop" className="wrap section">
        <div className="section-head">
          <h2>{q ? `Results for “${q}”` : category ? CATEGORY_LABELS[category] : 'All products'}</h2>
          <div className="filters" role="group" aria-label="Filter by category">
            <button className={!category ? 'pill active' : 'pill'} onClick={() => setParams({})}>All</button>
            {Object.entries(CATEGORY_LABELS).map(([key, label]) => (
              <button key={key} className={category === key ? 'pill active' : 'pill'} onClick={() => setParams({ category: key })}>
                {label}
              </button>
            ))}
          </div>
        </div>
        {isLoading && <Loading label="Loading products…" />}
        {error && <ErrorNote text={error} onRetry={reload} />}
        {data && !data.length && <p className="muted">Nothing found. Try another search.</p>}
        {data && (
          <div className="grid">
            {data.map((p) => <ProductCard key={p.id} product={p} />)}
          </div>
        )}
      </section>
    </>
  );
}
