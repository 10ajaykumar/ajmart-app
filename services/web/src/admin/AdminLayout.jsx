import { NavLink, Outlet } from 'react-router-dom';

const LINKS = [
  ['/admin', 'Dashboard', true],
  ['/admin/products', 'Products'],
  ['/admin/products/new', 'Add product'],
  ['/admin/orders', 'Orders'],
  ['/admin/activity', 'Live activity'],
];

export default function AdminLayout() {
  return (
    <div className="wrap console">
      <aside className="console-nav" aria-label="Admin console">
        <span className="eyebrow">Admin console</span>
        {LINKS.map(([to, label, end]) => (
          <NavLink key={to} to={to} end={end ?? true}>{label}</NavLink>
        ))}
      </aside>
      <div className="console-main">
        <Outlet />
      </div>
    </div>
  );
}
