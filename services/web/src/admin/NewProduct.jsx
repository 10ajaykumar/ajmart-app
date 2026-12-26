import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api, money } from '../api.js';
import { withBase } from '../base.js';
import { CATEGORY_LABELS, useApi } from '../components.jsx';
import { useStore } from '../state.jsx';

const MAX_BYTES = 5 * 1024 * 1024;
const TYPES = ['image/jpeg', 'image/png', 'image/webp'];

const EMPTY = { name: '', description: '', category: 'laptops', price: '', stock: '10' };

/** Add a product, or edit one (route /admin/products/:id/edit): details, price, stock and picture. */
export default function ProductForm() {
  const { id } = useParams();
  const isEdit = Boolean(id);
  const { notify } = useStore();
  const navigate = useNavigate();
  const health = useApi('/health');
  const input = useRef(null);
  const loadedStock = useRef(null);
  const [form, setForm] = useState(EMPTY);
  const [currentImage, setCurrentImage] = useState('');
  const [loadError, setLoadError] = useState('');
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState('');
  const [isDragging, setDragging] = useState(false);
  const [error, setError] = useState('');
  const [isBusy, setBusy] = useState(false);

  useEffect(() => {
    if (!isEdit) return;
    let alive = true;
    api(`/products/${encodeURIComponent(id)}`)
      .then((p) => {
        if (!alive) return;
        setForm({ name: p.name, description: p.description, category: p.category, price: String(p.priceCents / 100), stock: String(p.stock) });
        loadedStock.current = p.stock;
        setCurrentImage(withBase(p.imageUrl));
      })
      .catch((e) => alive && setLoadError(e.message));
    return () => {
      alive = false;
    };
  }, [id, isEdit]);

  useEffect(() => {
    if (!file) return setPreview('');
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  function pick(f) {
    setError('');
    if (!f) return;
    if (!TYPES.includes(f.type)) return setError('Image must be JPG, PNG or WEBP.');
    if (f.size > MAX_BYTES) return setError('Image must be 5 MB or smaller.');
    setFile(f);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!file && !isEdit) return setError('Choose an image.');
    setBusy(true);
    setError('');
    const data = new FormData();
    Object.entries(form).forEach(([k, v]) => data.append(k, v));
    // Unchanged stock is left out, so saving a new description never undoes a sale made meanwhile.
    if (isEdit && String(form.stock) === String(loadedStock.current)) data.delete('stock');
    if (file) data.append('image', file);
    try {
      const p = isEdit
        ? await api(`/products/${encodeURIComponent(id)}`, { method: 'PATCH', form: data })
        : await api('/products', { method: 'POST', form: data });
      notify(isEdit ? `${p.name} saved` : `${p.name} is now in the store`);
      navigate('/admin/products');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const shown = preview || currentImage;

  if (loadError) {
    return (
      <div className="card empty">
        <h2>Cannot open this product</h2>
        <p className="muted">{loadError}</p>
        <Link className="btn" to="/admin/products">Back to products</Link>
      </div>
    );
  }

  return (
    <>
      <div className="console-head">
        <div>
          <span className="eyebrow">Catalog</span>
          <h1>{isEdit ? 'Edit product' : 'Add a product'}</h1>
          {health.data && <p className="muted">Images are saved to: <b>{health.data.imageStorage === 's3' ? 'Amazon S3 bucket' : 'persistent volume'}</b></p>}
        </div>
      </div>
      <div className="new-product">
        <form className="card form" onSubmit={handleSubmit}>
          <div
            className={`dropzone${isDragging ? ' over' : ''}`}
            onClick={() => input.current.click()}
            onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && input.current.click()}
            onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => { e.preventDefault(); setDragging(false); pick(e.dataTransfer.files[0]); }}
            role="button"
            tabIndex={0}
            aria-label="Choose a product image"
          >
            {shown ? <img src={shown} alt={preview ? 'New picture' : 'Current picture'} /> : <><strong>Drop an image here</strong><span className="muted">or click to choose · JPG, PNG, WEBP · up to 5 MB</span></>}
            <input ref={input} type="file" accept={TYPES.join(',')} hidden onChange={(e) => pick(e.target.files[0])} />
          </div>
          {isEdit && (
            <div className="image-actions">
              <span className="muted small">{file ? `New picture: ${file.name}` : 'Showing the current picture.'}</span>
              <button type="button" className="btn ghost" onClick={() => input.current.click()}>Change image</button>
              {file && <button type="button" className="link" onClick={() => setFile(null)}>Keep the current one</button>}
            </div>
          )}
          <label>Name<input required minLength={2} maxLength={120} value={form.name} onChange={set('name')} /></label>
          <label>Description<textarea required minLength={5} maxLength={2000} rows={4} value={form.description} onChange={set('description')} /></label>
          <div className="row">
            <label>Category
              <select value={form.category} onChange={set('category')}>
                {Object.entries(CATEGORY_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
              </select>
            </label>
            <label>Price (₹)<input required type="number" min="1" max="10000000" step="0.01" value={form.price} onChange={set('price')} /></label>
            <label>Stock<input required type="number" min="0" max="100000" value={form.stock} onChange={set('stock')} /></label>
          </div>
          {error && <div className="alert" role="alert">{error}</div>}
          <div className="row">
            {isEdit && <Link to="/admin/products" className="btn ghost">Cancel</Link>}
            <button className="btn" disabled={isBusy}>{isBusy ? 'Saving…' : isEdit ? 'Save changes' : 'Publish product'}</button>
          </div>
        </form>

        <div className="preview-col">
          <span className="eyebrow">Live preview</span>
          <div className="card product-card">
            <div className="product-media">
              {shown ? <img src={shown} alt="" /> : <div className="placeholder">Your image</div>}
            </div>
            <div className="product-body">
              <span className="eyebrow">{CATEGORY_LABELS[form.category]}</span>
              <h3>{form.name || 'Product name'}</h3>
              <span className="price">{money(Math.round(Number(form.price || 0) * 100))}</span>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
