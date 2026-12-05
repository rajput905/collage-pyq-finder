const express = require('express');
const bcrypt = require('bcryptjs');
const rateLimit = require('express-rate-limit');
const env = require('../config/env');
const { User } = require('../models');
const { signToken, requireAuth } = require('../middleware/auth');
const { badRequest, unauthorized, forbidden } = require('../utils/httpError');
const { cleanString } = require('../utils/validate');

const router = express.Router();

// Slow down password guessing.
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  skip: () => env.isTest,
  message: { message: 'Too many attempts, please try again in a few minutes' },
});

function validatePassword(pw) {
  if (typeof pw !== 'string' || pw.length < 8) throw badRequest('Password must be at least 8 characters');
  if (pw.length > 72) throw badRequest('Password must be at most 72 characters');
  if (!/[A-Za-z]/.test(pw) || !/[0-9]/.test(pw)) throw badRequest('Password must contain letters and numbers');
}

// POST /api/auth/signup
router.post('/signup', authLimiter, async (req, res) => {
  const name = cleanString(req.body.name, 'Name', { required: true, min: 2, max: 60 });
  const email = cleanString(req.body.email, 'Email', { required: true, max: 120 }).toLowerCase();
  const { password } = req.body;
  validatePassword(password);

  let role = 'student';
  if (req.body.role === 'cr') {
    if (!env.CR_SIGNUP_CODE) throw forbidden('CR sign-up is disabled. Ask the admin to set CR_SIGNUP_CODE.');
    if (String(req.body.crCode || '').trim() !== env.CR_SIGNUP_CODE) throw badRequest('Invalid CR code');
    role = 'cr';
  }

  if (await User.exists({ email })) throw badRequest('An account with this email already exists');
  const passwordHash = await bcrypt.hash(password, 10);
  const user = await User.create({ name, email, passwordHash, role });
  res.status(201).json({ token: signToken(user), user });
});

// POST /api/auth/login
router.post('/login', authLimiter, async (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const password = String(req.body.password || '');
  if (!email || !password) throw badRequest('Email and password are required');

  const user = await User.findOne({ email }).select('+passwordHash');
  const ok = user ? await bcrypt.compare(password, user.passwordHash) : false;
  if (!ok) throw unauthorized('Wrong email or password');
  res.json({ token: signToken(user), user });
});

// GET /api/auth/me
router.get('/me', requireAuth, (req, res) => {
  res.json({ user: req.user });
});

module.exports = router;
