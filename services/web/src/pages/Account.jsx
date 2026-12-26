import { money } from '../api.js';
import { ErrorNote, Loading, OrderList, useApi } from '../components.jsx';
import { useStore } from '../state.jsx';

export default function Account() {
  const { user, cart } = useStore();
  const { data: orders, error, isLoading, reload } = useApi('/orders');
  const spent = (orders || []).reduce((s, o) => s + o.totalCents, 0);

  return (
    <section className="wrap section">
      <div className="console-head">
        <div>
          <span className="eyebrow">My account</span>
          <h1>Hi, {user.name}</h1>
          <p className="muted">{user.email}</p>
        </div>
      </div>
      <div className="kpis">
        <div className="kpi"><span>Orders</span><strong>{orders?.length ?? '–'}</strong></div>
        <div className="kpi"><span>Total spent</span><strong>{orders ? money(spent) : '–'}</strong></div>
        <div className="kpi"><span>In your cart</span><strong>{cart.units}</strong></div>
      </div>
      <h2>Order history</h2>
      {isLoading && <Loading />}
      {error && <ErrorNote text={error} onRetry={reload} />}
      {orders && <OrderList orders={orders} />}
    </section>
  );
}
