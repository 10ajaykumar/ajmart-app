import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { withBase } from '../base.js';
import { ErrorNote } from '../components.jsx';

const PARTS = ['backend', 'database', 'images'];
const REFRESH_MS = 5000;

/** Asks the backend for its health. It answers with 503 and the same JSON when something it needs is down. */
async function readHealth() {
  const body = await fetch(withBase('/api/health')).then((r) => r.json()).catch(() => null);
  const isBackend = body?.service === 'backend';
  return { backend: isBackend, database: isBackend && body.database === 'up', images: isBackend && body.images === 'up' };
}

/** The latest orders, and the health of the backend, its database and its image store. */
export default function Activity() {
  const [feed, setFeed] = useState([]);
  const [health, setHealth] = useState({});
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    async function load() {
      try {
        const notes = await api('/notifications');
        if (alive) {
          setFeed(notes);
          setError('');
        }
      } catch (e) {
        if (alive) setError(e.message);
      }
      const parts = await readHealth();
      if (alive) setHealth(parts);
    }
    load();
    const id = setInterval(load, REFRESH_MS);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, []);

  return (
    <>
      <div className="console-head">
        <div>
          <span className="eyebrow">Operations</span>
          <h1>Live activity</h1>
          <p className="muted">Refreshes every 5 seconds.</p>
        </div>
      </div>
      <div className="health-row">
        {PARTS.map((s) => (
          <div key={s} className="card health">
            <span className={`dot ${health[s] === undefined ? '' : health[s] ? 'up' : 'down'}`} aria-hidden="true" />
            <strong>{s}</strong>
            <span className="muted">{health[s] === undefined ? 'checking' : health[s] ? 'healthy' : 'not responding'}</span>
          </div>
        ))}
      </div>
      <section className="card panel">
        <h2>Order events</h2>
        {error && <ErrorNote text={error} />}
        {!feed.length && !error && <p className="muted">No events yet. Place an order and it appears here within seconds.</p>}
        <ul className="feed">
          {feed.map((n) => (
            <li key={n.id}><time>{new Date(n.at).toLocaleTimeString()}</time><span>{n.message}</span></li>
          ))}
        </ul>
      </section>
    </>
  );
}
