import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api, money } from '../api.js';
import { withBase } from '../base.js';
import { CATEGORY_LABELS, ErrorNote, Loading, useApi } from '../components.jsx';
import { useStore } from '../state.jsx';

export default function AdminProducts() {
  const { data, error, isLoading, reload } = useApi('/products');
  const { notify } = useStore();
  const [filter, setFilter] = useState('');
  const rows = (data ?? []).filter((p) => p.name.toLowerCase().includes(filter.toLowerCase()));

  async function handleDelete(p) {
    if (!window.confirm(`Delete "${p.name}"? Its image is deleted too.`)) return;
    try {
      await api(`/products/${p.id}`, { method: 'DELETE' });
      notify(`${p.name} deleted`);
      reload();
    } catch (e) {
      notify(e.message, 'error');
    }
  }

  return (
    <>
      <div className="console-head">
        <div>
          <span className="eyebrow">Catalog</span>
          <h1>Products</h1>
        </div>
        <Link to="/admin/products/new" className="btn">Add product</Link>
      </div>
      <input className="filter-input" placeholder="Filter by name" value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="Filter products" />
      {isLoading && <Loading />}
      {error && <ErrorNote text={error} onRetry={reload} />}
      {data && (
        <div className="card table-wrap">
          <table className="table">
            <thead><tr><th>Product</th><th>Category</th><th className="num">Price</th><th className="num">Stock</th><th /></tr></thead>
            <tbody>
              {rows.map((p) => (
                <tr key={p.id}>
                  <td className="with-thumb"><img src={withBase(p.imageUrl)} alt="" width="40" height="40" /><Link to={`/products/${p.id}`}>{p.name}</Link></td>
                  <td>{CATEGORY_LABELS[p.category]}</td>
                  <td className="num">{money(p.priceCents)}</td>
                  <td className="num">{p.stock}</td>
                  <td className="num actions">
                    <Link to={`/admin/products/${p.id}/edit`} className="link">Edit</Link>
                    <button className="link danger" onClick={() => handleDelete(p)}>Delete</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
