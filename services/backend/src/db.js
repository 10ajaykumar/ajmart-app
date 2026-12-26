// The Postgres connection. Everything else only uses query(), tx() and exec(), so tests can pass an in-process Postgres.
const fs = require('node:fs');
const path = require('node:path');
const { Pool } = require('pg');

function createDb(connectionString) {
  const pool = new Pool({ connectionString, max: 10, connectionTimeoutMillis: 5000 });
  pool.on('error', (e) => console.error('idle database connection failed:', e.message));

  const rows = (client) => async (sql, params) => (await client.query(sql, params)).rows;

  return {
    query: rows(pool),
    exec: (sql) => pool.query(sql),
    /** Runs fn in one transaction: all of it is saved, or none of it. */
    async tx(fn) {
      const client = await pool.connect();
      let broken;
      try {
        await client.query('BEGIN');
        const result = await fn(rows(client));
        await client.query('COMMIT');
        return result;
      } catch (e) {
        await client.query('ROLLBACK').catch((rollbackError) => { broken = rollbackError; });
        throw e;
      } finally {
        client.release(broken);
      }
    },
    close: () => pool.end(),
  };
}

const migrate = (db) => db.exec(fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8'));

module.exports = { createDb, migrate };
