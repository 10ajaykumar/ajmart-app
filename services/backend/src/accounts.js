// Accounts: register, sign in, and the two starter accounts.
const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { validateRegistration, validateLogin } = require('./account-rules');
const { HttpError, ISSUER } = require('./http');

const TOKEN_LIFETIME = '8h';
const HASH_ROUNDS = 10;
const UNIQUE_VIOLATION = '23505';

const publicUser = (u) => ({ id: u.id, email: u.email, name: u.name, role: u.role });

/** Creates the starter accounts, or updates their passwords to match the settings. */
async function seedAccounts(db, accounts) {
  for (const a of accounts) {
    if (!a.email || !a.password) continue;
    await db.query(
      `INSERT INTO users (email, name, hash, role) VALUES ($1, $2, $3, $4)
       ON CONFLICT (email) DO UPDATE SET hash = EXCLUDED.hash, role = EXCLUDED.role`,
      [a.email.toLowerCase(), a.name, await bcrypt.hash(a.password, HASH_ROUNDS), a.role],
    );
  }
}

function accountRoutes({ db, jwtSecret, guards }) {
  const router = express.Router();

  const session = (u) => ({
    token: jwt.sign({ sub: String(u.id), email: u.email, name: u.name, role: u.role }, jwtSecret, {
      algorithm: 'HS256', expiresIn: TOKEN_LIFETIME, issuer: ISSUER,
    }),
    user: publicUser(u),
  });

  router.post('/auth/register', async (req, res) => {
    const { errors, value } = validateRegistration(req.body);
    if (errors.length) throw new HttpError(400, errors);
    const hash = await bcrypt.hash(value.password, HASH_ROUNDS);
    try {
      const [user] = await db.query(
        `INSERT INTO users (email, name, hash, role) VALUES ($1, $2, $3, 'customer') RETURNING id, email, name, role`,
        [value.email, value.name, hash],
      );
      res.status(201).json(session(user));
    } catch (e) {
      if (e.code === UNIQUE_VIOLATION) throw new HttpError(409, 'An account with this email already exists.');
      throw e;
    }
  });

  router.post('/auth/login', async (req, res) => {
    const { errors, value } = validateLogin(req.body);
    if (errors.length) throw new HttpError(400, errors);
    const [user] = await db.query('SELECT id, email, name, hash, role FROM users WHERE email = $1', [value.email]);
    const ok = user && (await bcrypt.compare(value.password, user.hash));
    if (!ok) throw new HttpError(401, 'Wrong email or password.');
    res.json(session(user));
  });

  router.get('/auth/me', guards.signedIn, (req, res) => res.json(req.user));

  return router;
}

module.exports = { accountRoutes, seedAccounts };
