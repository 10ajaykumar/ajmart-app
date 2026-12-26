// Small helpers shared by every route file.
const jwt = require('jsonwebtoken');

const ISSUER = 'ajmart-lite';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** An expected failure. The error handler in app.js turns it into { errors: [...] } with this status. */
class HttpError extends Error {
  constructor(status, errors) {
    const list = [].concat(errors);
    super(list.join(' '));
    this.status = status;
    this.errors = list;
  }
}

const isUuid = (s) => typeof s === 'string' && UUID.test(s);

function createGuards(jwtSecret) {
  /** Requires a valid sign-in token and sets req.user. */
  function signedIn(req, _res, next) {
    const header = req.get('authorization') || '';
    try {
      const claims = jwt.verify(header.replace(/^Bearer /, ''), jwtSecret, { algorithms: ['HS256'], issuer: ISSUER });
      req.user = { id: Number(claims.sub), email: claims.email, name: claims.name, role: claims.role };
    } catch {
      throw new HttpError(401, 'Sign in again.');
    }
    next();
  }

  function adminOnly(req, _res, next) {
    if (req.user.role !== 'admin') throw new HttpError(403, 'Administrators only.');
    next();
  }

  return { signedIn, admin: [signedIn, adminOnly] };
}

module.exports = { HttpError, isUuid, createGuards, ISSUER };
