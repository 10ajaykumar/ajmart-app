import { Link, Navigate, NavLink, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { useStore } from './state.jsx';

import Home from './pages/Home.jsx';
import ProductPage from './pages/ProductPage.jsx';
import CartPage from './pages/CartPage.jsx';
import Checkout from './pages/Checkout.jsx';
import OrderDone from './pages/OrderDone.jsx';
import { SignIn, Register } from './pages/Auth.jsx';
import Account from './pages/Account.jsx';
import AdminLayout from './admin/AdminLayout.jsx';
import Dashboard from './admin/Dashboard.jsx';
import AdminProducts from './admin/AdminProducts.jsx';
import NewProduct from './admin/NewProduct.jsx';
import AdminOrders from './admin/AdminOrders.jsx';
import Activity from './admin/Activity.jsx';

function RequireUser({ children, admin = false }) {
  const { user } = useStore();
  const location = useLocation();
  if (!user) return <Navigate to={`/signin?next=${encodeURIComponent(location.pathname)}`} replace />;
  if (admin && user.role !== 'admin') return <Navigate to="/" replace />;
  return children;
}

function Header() {
  const { user, cart, signOut } = useStore();
  const navigate = useNavigate();
  const [q, setQ] = useState('');
  // No search box on the sign-in and create-account pages: they are about one task only.
  const isAuthPage = ['/signin', '/register'].includes(useLocation().pathname);

  return (
    <header className="topbar">
      <div className="wrap topbar-row">
        <Link to="/" className="brand" aria-label="AJ Mart home">
          <span className="brand-text"><span className="brand-name"><span className="brand-aj">AJ</span> <span className="brand-mart">Mart</span></span><small className="brand-tagline">Shop Smart. Live Better.</small></span>
        </Link>
        {!isAuthPage && (
        <form
          className="search"
          role="search"
          onSubmit={(e) => {
            e.preventDefault();
            navigate(q.trim() ? `/?q=${encodeURIComponent(q.trim())}` : '/');
          }}
        >
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search laptops, earbuds, kettles…" aria-label="Search products" />
        </form>
        )}
        <nav className="nav">
          {user?.role === 'admin' && <NavLink to="/admin">Admin console</NavLink>}
          {user && <NavLink to="/account">My account</NavLink>}
          {user ? (
            <button className="link" onClick={() => { signOut(); navigate('/'); }}>Sign out</button>
          ) : (
            <NavLink to="/signin" className="cart-link">Sign in</NavLink>
          )}
          {user && (
            <NavLink to="/cart" className="cart-link" aria-label={`Cart, ${cart.units} items`}>
              Cart <span className="badge">{cart.units}</span>
            </NavLink>
          )}
        </nav>
      </div>
    </header>
  );
}

function Toast() {
  const { toast } = useStore();
  if (!toast) return null;
  return <div className={`toast ${toast.kind}`} role="status">{toast.text}</div>;
}

export default function App() {
  const { pathname } = useLocation();
  useEffect(() => {
    // Jump, not animate: a smooth scroll on every route change feels slow and can swallow early clicks.
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  }, [pathname]);

  return (
    <>
      <Header />
      <main>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/products/:id" element={<ProductPage />} />
          <Route path="/cart" element={<RequireUser><CartPage /></RequireUser>} />
          <Route path="/signin" element={<SignIn />} />
          <Route path="/register" element={<Register />} />
          <Route path="/checkout" element={<RequireUser><Checkout /></RequireUser>} />
          <Route path="/orders/:id/done" element={<RequireUser><OrderDone /></RequireUser>} />
          <Route path="/account" element={<RequireUser><Account /></RequireUser>} />
          <Route path="/admin" element={<RequireUser admin><AdminLayout /></RequireUser>}>
            <Route index element={<Dashboard />} />
            <Route path="products" element={<AdminProducts />} />
            <Route path="products/new" element={<NewProduct />} />
            <Route path="products/:id/edit" element={<NewProduct />} />
            <Route path="orders" element={<AdminOrders />} />
            <Route path="activity" element={<Activity />} />
          </Route>
          <Route path="*" element={<div className="wrap empty"><h1>Page not found</h1><Link className="btn" to="/">Back to the store</Link></div>} />
        </Routes>
      </main>
      <Toast />
    </>
  );
}
