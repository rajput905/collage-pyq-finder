const jwt = require('jsonwebtoken');
const env = require('../config/env');
const { User } = require('../models');
const { unauthorized, forbidden } = require('../utils/httpError');

// Small cache so every request does not need a database round trip to load the user
// (noticeable with a remote database such as Atlas). Entries live 30 seconds.
const USER_TTL_MS = 30 * 1000;
const userCache = new Map(); // id -> { user, expires }

async function loadUser(id) {
  const hit = userCache.get(id);
  if (hit && hit.expires > Date.now()) return hit.user;
  const user = await User.findById(id);
  if (userCache.size > 5000) userCache.clear();
  if (user) userCache.set(id, { user, expires: Date.now() + USER_TTL_MS });
  else userCache.delete(id);
  return user;
}

function signToken(user) {
  return jwt.sign({ sub: String(user._id), role: user.role }, env.JWT_SECRET, { expiresIn: env.JWT_EXPIRES_IN });
}

/** Requires "Authorization: Bearer <jwt>" and loads req.user. */
async function requireAuth(req, _res, next) {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');
  if (scheme !== 'Bearer' || !token) throw unauthorized('Please log in to continue');

  let payload;
  try {
    payload = jwt.verify(token, env.JWT_SECRET);
  } catch (err) {
    throw unauthorized(err.name === 'TokenExpiredError' ? 'Your session expired, please log in again' : 'Invalid session, please log in again');
  }
  const user = await loadUser(payload.sub);
  if (!user) throw unauthorized('Account not found, please log in again');
  req.user = user;
  next();
}

/** Allows only the given roles (call after requireAuth). */
function requireRole(...roles) {
  return (req, _res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      throw forbidden(`Only ${roles.map((r) => (r === 'cr' ? 'class representatives' : r + 's')).join(' or ')} can do this`);
    }
    next();
  };
}

module.exports = { signToken, requireAuth, requireRole };
