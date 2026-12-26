// Signed-in user and cart, shared by every page.
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, tokenStore } from './api.js';

const Ctx = createContext(null);
const EMPTY_CART = { items: [], units: 0, subtotalCents: 0 };

function readUser() {
  const t = tokenStore.get();
  if (!t) return null;
  try {
    const claims = JSON.parse(atob(t.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
    if (claims.exp * 1000 < Date.now()) return null;
    return { id: claims.sub, email: claims.email, name: claims.name, role: claims.role };
  } catch {
    return null;
  }
}

export function StoreProvider({ children }) {
  const [user, setUser] = useState(readUser);
  const [cart, setCart] = useState(EMPTY_CART);
  const [toast, setToast] = useState(null);

  const notify = useCallback((text, kind = 'ok') => {
    setToast({ text, kind, id: Date.now() });
    setTimeout(() => setToast(null), 3200);
  }, []);

  const refreshCart = useCallback(async () => {
    if (!readUser()) return setCart(EMPTY_CART);
    try {
      setCart(await api('/cart'));
    } catch {
      setCart(EMPTY_CART);
    }
  }, []);

  useEffect(() => {
    refreshCart();
  }, [user, refreshCart]);

  const value = useMemo(
    () => ({
      user,
      cart,
      toast,
      notify,
      refreshCart,
      signIn(token) {
        tokenStore.set(token);
        setUser(readUser());
      },
      signOut() {
        tokenStore.set(null);
        setUser(null);
        setCart(EMPTY_CART);
      },
      async addToCart(productId, quantity = 1) {
        setCart(await api('/cart/items', { method: 'POST', body: { productId, quantity } }));
      },
      async setQuantity(productId, quantity) {
        setCart(await api(`/cart/items/${encodeURIComponent(productId)}`, { method: 'PATCH', body: { quantity } }));
      },
    }),
    [user, cart, toast, notify, refreshCart],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useStore = () => useContext(Ctx);
