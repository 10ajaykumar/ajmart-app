import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, money } from '../api.js';
import { useStore } from '../state.jsx';
import { Summary } from './CartPage.jsx';
import { estimate } from '../pricing.js';
import { cardBrand, formatCardNumber, formatExpiry, isValidCardNumber } from '../cardFormat.js';

const FIELDS = [
  ['fullName', 'Full name', 'name'],
  ['address', 'Street address', 'street-address'],
  ['city', 'City', 'address-level2'],
  ['state', 'State', 'address-level1'],
  ['postalCode', 'PIN code', 'postal-code'],
  ['country', 'Country', 'country-name'],
];

export default function Checkout() {
  const { user, cart, refreshCart, notify } = useStore();
  const navigate = useNavigate();
  const [step, setStep] = useState(1);
  const [shipping, setShipping] = useState({ fullName: user?.name || '', address: '', city: '', state: '', postalCode: '', country: 'India' });
  const [card, setCard] = useState({ number: '', expiry: '', cvc: '' });
  const [nameOnCard, setNameOnCard] = useState(user?.name || '');
  const [error, setError] = useState('');
  const [isPaying, setPaying] = useState(false);

  if (!cart.items.length && !isPaying) {
    return (
      <section className="wrap section empty">
        <h1>Nothing to check out</h1>
        <Link className="btn" to="/">Back to the store</Link>
      </section>
    );
  }

  async function handlePay(e) {
    e.preventDefault();
    setError('');
    if (!isValidCardNumber(card.number)) {
      setError('Enter the 16-digit card number.');
      return;
    }
    setPaying(true);
    try {
      const order = await api('/orders/checkout', { method: 'POST', body: { shipping, card } });
      await refreshCart();
      notify('Payment approved. Thank you!');
      navigate(`/orders/${order.id}/done`, { state: { order } });
    } catch (err) {
      setError(err.message);
      setPaying(false);
    }
  }

  return (
    <section className="wrap section two-col">
      <div>
        <ol className="steps" aria-label="Checkout steps">
          <li className={step === 1 ? 'active' : 'done'}>1 · Shipping</li>
          <li className={step === 2 ? 'active' : ''}>2 · Payment</li>
        </ol>

        {step === 1 && (
          <form className="card form shipping-form" onSubmit={(e) => { e.preventDefault(); setStep(2); }}>
            <h2>Where should we send it?</h2>
            {FIELDS.map(([key, label, auto]) => (
              <label key={key}>
                {label}
                {key === 'postalCode' ? (
                  <input required inputMode="numeric" maxLength={6} pattern="[0-9]{6}" title="6-digit PIN code"
                    placeholder="6 digits" autoComplete={auto} value={shipping.postalCode}
                    onChange={(e) => setShipping({ ...shipping, postalCode: e.target.value.replace(/\D/g, '').slice(0, 6) })} />
                ) : (
                  <input required maxLength={120} autoComplete={auto} value={shipping[key]}
                    onChange={(e) => setShipping({ ...shipping, [key]: e.target.value })} />
                )}
              </label>
            ))}
            <button className="btn">Continue to payment</button>
          </form>
        )}

        {step === 2 && (
          <form className="card form" onSubmit={handlePay}>
            <div className="pay-head">
              <h2>Payment</h2>
              <span className="pay-secure">🔒 Secure payment</span>
            </div>
            <p className="muted small pay-accepts">Credit and debit cards: Visa · Mastercard · RuPay · American Express</p>
            <label>
              Card number
              <span className="card-input">
                <input required inputMode="numeric" autoComplete="cc-number" placeholder="1234 5678 9012 3456"
                  minLength={15} value={card.number}
                  onChange={(e) => setCard({ ...card, number: formatCardNumber(e.target.value) })} />
                {cardBrand(card.number) && <span className="card-brand">{cardBrand(card.number)}</span>}
              </span>
            </label>
            <label>
              Name on card
              <input required autoComplete="cc-name" placeholder="As printed on the card" maxLength={60}
                value={nameOnCard} onChange={(e) => setNameOnCard(e.target.value)} />
            </label>
            <div className="row">
              <label>Expiry date<input required inputMode="numeric" placeholder="MM/YY" autoComplete="cc-exp" maxLength={5}
                pattern="(0[1-9]|1[0-2])/[0-9]{2}" title="Month and year, for example 08/28"
                value={card.expiry} onChange={(e) => setCard({ ...card, expiry: formatExpiry(e.target.value) })} /></label>
              <label>CVV<input required type="password" inputMode="numeric" placeholder="•••" autoComplete="cc-csc"
                minLength={3} maxLength={4} value={card.cvc}
                onChange={(e) => setCard({ ...card, cvc: e.target.value.replace(/\D/g, '').slice(0, 4) })} /></label>
            </div>
            {error && <div className="alert" role="alert">{error}</div>}
            <div className="row">
              <button type="button" className="btn ghost" onClick={() => setStep(1)}>Back</button>
              <button className="btn" disabled={isPaying}>{isPaying ? 'Processing payment…' : `Pay ${money(estimate(cart.subtotalCents).totalCents)}`}</button>
            </div>
            <p className="muted small">Delivering to {shipping.fullName}, {shipping.address}, {shipping.city}, {shipping.state} {shipping.postalCode}</p>
            <p className="muted small">Your card details are sent straight to the payment service and are never saved by AJ Mart.</p>
          </form>
        )}
      </div>
      <Summary subtotalCents={cart.subtotalCents} />
    </section>
  );
}
