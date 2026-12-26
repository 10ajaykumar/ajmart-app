import { Link } from 'react-router-dom';
import { money } from '../api.js';
import { ErrorNote, Loading, useApi } from '../components.jsx';

export default function Dashboard() {
  const stats = useApi('/orders/stats');
  const products = useApi('/products');
  const top = stats.data?.topProducts ?? [];
  const max = Math.max(1, ...top.map((t) => t.revenueCents));
  const lowStock = (products.data ?? []).filter((p) => p.stock <= 5);

  return (
    <>
      <div className="console-head">
        <div>
          <span className="eyebrow">Overview</span>
          <h1>Store dashboard</h1>
        </div>
        <Link to="/admin/products/new" className="btn">Add product</Link>
      </div>

      {stats.error && <ErrorNote text={stats.error} onRetry={stats.reload} />}
      <div className="kpis">
        <div className="kpi"><span>Revenue</span><strong>{stats.data ? money(stats.data.revenueCents) : '–'}</strong></div>
        <div className="kpi"><span>Orders</span><strong>{stats.data?.orders ?? '–'}</strong></div>
        <div className="kpi"><span>Customers</span><strong>{stats.data?.customers ?? '–'}</strong></div>
        <div className="kpi"><span>Products</span><strong>{products.data?.length ?? '–'}</strong></div>
      </div>

      <div className="panels">
        <section className="card panel">
          <h2>Top products by revenue</h2>
          {stats.isLoading && <Loading />}
          {stats.data && !top.length && <p className="muted">No sales yet. Place an order to see this chart.</p>}
          <ul className="bars">
            {top.map((t) => (
              <li key={t.name}>
                <span className="bar-label">{t.name}</span>
                <span className="bar-track" title={`${t.units} sold`}>
                  <span className="bar-fill" style={{ transform: `scaleX(${t.revenueCents / max})` }} />
                </span>
                <span className="num">{money(t.revenueCents)}</span>
              </li>
            ))}
          </ul>
        </section>
        <section className="card panel">
          <h2>Low stock</h2>
          {products.isLoading && <Loading />}
          {products.data && !lowStock.length && <p className="muted">All products have more than 5 in stock.</p>}
          <ul className="plain">
            {lowStock.map((p) => <li key={p.id}><span>{p.name}</span><span className="chip warn">{p.stock} left</span></li>)}
          </ul>
        </section>
      </div>
    </>
  );
}
