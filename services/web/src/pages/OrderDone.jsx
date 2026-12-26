import { Link, useLocation, useParams } from 'react-router-dom';
import { money } from '../api.js';
import { InvoiceButton } from '../components.jsx';

export default function OrderDone() {
  const { id } = useParams();
  const order = useLocation().state?.order;
  return (
    <section className="wrap section empty">
      <div className="success-mark" aria-hidden="true">✓</div>
      <h1>Order confirmed</h1>
      <p className="lead">Thanks for shopping with AJ Mart. Your order number is <span className="mono">#{id.slice(0, 8)}</span>.</p>
      {order && <p className="muted">We charged {money(order.totalCents)} to the card ending {order.cardLast4}. A confirmation email is on its way to {order.userEmail}.</p>}
      <div className="hero-actions center">
        <InvoiceButton orderId={id} className="btn" />
        <Link className="btn ghost" to="/account">See my orders</Link>
        <Link className="btn ghost" to="/">Keep shopping</Link>
      </div>
    </section>
  );
}
