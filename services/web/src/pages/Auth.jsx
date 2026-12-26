import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { api, money } from '../api.js';
import { withBase } from '../base.js';
import { useApi } from '../components.jsx';
import { useStore } from '../state.jsx';

// Only allow redirects to pages on this site.
function safeNext(value, fallback) {
  return value && value.startsWith('/') && !value.startsWith('//') ? value : fallback;
}

function AuthForm({ mode }) {
  const { signIn } = useStore();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [form, setForm] = useState({ name: '', email: '', password: '', confirm: '' });
  const [error, setError] = useState('');
  const [isBusy, setBusy] = useState(false);
  const isRegister = mode === 'register';

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    if (isRegister && form.password !== form.confirm) return setError('The passwords do not match.');
    setBusy(true);
    try {
      const body = isRegister
        ? { name: form.name, email: form.email, password: form.password }
        : { email: form.email, password: form.password };
      const { token, user } = await api(isRegister ? '/auth/register' : '/auth/login', { method: 'POST', body });
      signIn(token);
      navigate(safeNext(params.get('next'), user.role === 'admin' ? '/admin' : '/'));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  const set = (k) => (e) => {
    setForm({ ...form, [k]: e.target.value });
    setError('');
  };

  return (
    <section className="auth">
      <div className="card auth-shell">
        <aside className="auth-side">
          <span className="brand"><span className="brand-text"><span className="brand-name"><span className="brand-aj">AJ</span> <span className="brand-mart">Mart</span></span><small className="brand-tagline">Shop Smart. Live Better.</small></span></span>
          <div>
            <p className="auth-kicker">{isRegister ? 'New customers' : 'AJ Mart members'}</p>
            <h2>{isRegister ? 'Free shipping on your first order over ₹4,999' : 'Pick up where you left off'}</h2>
          </div>
          <TrendingNow />
          <ul className="auth-trust">
            <li><strong>Secure checkout</strong><span>Card details never stored</span></li>
            <li><strong>GST invoice</strong><span>PDF with every order</span></li>
            <li><strong>Easy returns</strong><span>30 days, no questions</span></li>
          </ul>
        </aside>
      <form className="form auth-form" onSubmit={handleSubmit}>
        <h1>{isRegister ? 'Create your account' : 'Welcome back'}</h1>
        <p className="muted">{isRegister ? 'It takes less than a minute.' : 'Sign in to shop, track orders and check out.'}</p>
        {isRegister && <label>Name<input required minLength={2} maxLength={80} autoComplete="name" value={form.name} onChange={set('name')} /></label>}
        <label>Email<input required type="email" autoComplete="email" value={form.email} onChange={set('email')} /></label>
        <div className={isRegister ? 'auth-pair' : undefined}>
          <label>Password<input required type="password" minLength={isRegister ? 8 : 1} maxLength={128} autoComplete={isRegister ? 'new-password' : 'current-password'} value={form.password} onChange={set('password')} /></label>
          {isRegister && (
            <label>
              Confirm password
              <input required type="password" minLength={8} maxLength={128} autoComplete="new-password" value={form.confirm} onChange={set('confirm')}
                aria-invalid={form.confirm !== '' && form.confirm !== form.password} />
            </label>
          )}
        </div>
        {isRegister && (
          <p className={`small ${form.confirm && form.confirm !== form.password ? 'field-error' : 'muted'}`} aria-live="polite">
            {form.confirm && form.confirm !== form.password ? 'The passwords do not match yet.' : 'At least 8 characters.'}
          </p>
        )}
        {error && <div className="alert" role="alert">{error}</div>}
        <button className="btn block" disabled={isBusy}>{isBusy ? 'Please wait…' : isRegister ? 'Create account' : 'Sign in'}</button>
        <p className="muted center">
          {isRegister ? <>Already have an account? <Link to="/signin">Sign in</Link></> : <>New here? <Link to="/register">Create an account</Link></>}
        </p>
      </form>
      </div>
    </section>
  );
}

export const SignIn = () => <AuthForm mode="signin" />;
export const Register = () => <AuthForm mode="register" />;

/** Three popular products from the real catalogue, like the "trending" strip on real store sign-in pages. */
function TrendingNow() {
  const { data } = useApi('/products');
  const picks = pickTrending(data || []);
  if (!picks.length) return null;
  return (
    <div className="auth-trending">
      <p className="auth-kicker">Trending now</p>
      <div className="auth-trending-row">
        {picks.map((p) => (
          <Link key={p.id} to={`/products/${p.id}`} className="auth-product">
            <img src={withBase(p.imageUrl)} alt="" loading="lazy" />
            <span className="auth-product-name">{p.name}</span>
            <span className="auth-product-price">{money(p.priceCents)}</span>
          </Link>
        ))}
      </div>
    </div>
  );
}

/** One in-stock product from each of three different categories, the priciest of each. */
function pickTrending(products) {
  const byCategory = new Map();
  for (const p of products) {
    if (p.stock <= 0 || !p.imageUrl) continue;
    const best = byCategory.get(p.category);
    if (!best || p.priceCents > best.priceCents) byCategory.set(p.category, p);
  }
  return ['laptops', 'audio', 'wearables', 'gadgets', 'home-appliances', 'desktops']
    .map((c) => byCategory.get(c))
    .filter(Boolean)
    .slice(0, 3);
}
