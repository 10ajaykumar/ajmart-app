import { Link } from 'react-router-dom';
import { money } from '../api.js';
import { withBase } from '../base.js';
import { estimate, FREE_SHIPPING_FROM_CENTS, TAX_PERCENT } from '../pricing.js';
import { useStore } from '../state.jsx';

export function Summary({ subtotalCents, children }) {
  const t = estimate(subtotalCents);
  return (
    <aside className="card summary">
      <h2>Order summary</h2>
      <dl>
        <div><dt>Subtotal</dt><dd>{money(t.subtotalCents)}</dd></div>
        <div><dt>Shipping</dt><dd>{t.shippingCents ? money(t.shippingCents) : 'Free'}</dd></div>
        <div><dt>GST ({TAX_PERCENT}%)</dt><dd>{money(t.taxCents)}</dd></div>
        <div className="total"><dt>Total</dt><dd>{money(t.totalCents)}</dd></div>
      </dl>
      {t.shippingCents > 0 && <p className="muted small">Add {money(FREE_SHIPPING_FROM_CENTS - t.subtotalCents)} more for free shipping.</p>}
      {children}
    </aside>
  );
}

export default function CartPage() {
  const { user, cart, setQuantity, notify } = useStore();

  if (!user) {
    return (
      <section className="wrap section empty">
        <h1>Your cart</h1>
        <p className="muted">Sign in to add items and see your cart.</p>
        <Link className="btn" to="/signin?next=/cart">Sign in</Link>
      </section>
    );
  }
  if (!cart.items.length) {
    return (
      <section className="wrap section empty">
        <h1>Your cart is empty</h1>
        <p className="muted">Find something you like and it will show up here.</p>
        <Link className="btn" to="/">Start shopping</Link>
      </section>
    );
  }

  const change = async (id, q) => {
    try {
      await setQuantity(id, q);
    } catch (e) {
      notify(e.message, 'error');
    }
  };

  return (
    <section className="wrap section two-col">
      <div>
        <h1>Your cart <span className="muted">({cart.units} items)</span></h1>
        <ul className="cart-lines">
          {cart.items.map((it) => (
            <li key={it.productId} className="card cart-line">
              <img src={withBase(it.imageUrl)} alt="" width="96" height="96" />
              <div className="grow">
                <Link to={`/products/${it.productId}`}><strong>{it.name}</strong></Link>
                <div className="muted">{money(it.priceCents)} each</div>
              </div>
              <div className="stepper" aria-label={`Quantity for ${it.name}`}>
                <button onClick={() => change(it.productId, it.quantity - 1)} aria-label="One less">−</button>
                <span>{it.quantity}</span>
                <button onClick={() => change(it.productId, it.quantity + 1)} aria-label="One more">+</button>
              </div>
              <strong className="num">{money(it.priceCents * it.quantity)}</strong>
              <button className="link danger" onClick={() => change(it.productId, 0)}>Remove</button>
            </li>
          ))}
        </ul>
      </div>
      <Summary subtotalCents={cart.subtotalCents}>
        <Link to="/checkout" className="btn block">Go to checkout</Link>
      </Summary>
    </section>
  );
}
