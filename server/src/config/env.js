const path = require('path');
const crypto = require('crypto');

// Load server/.env (this file lives in server/src/config).
require('dotenv').config({ path: path.join(__dirname, '..', '..', '.env'), quiet: true });

const NODE_ENV = process.env.NODE_ENV || 'development';
const isProduction = NODE_ENV === 'production';
const isTest = NODE_ENV === 'test';

function bool(value, fallback) {
  if (value === undefined || value === '') return fallback;
  return ['1', 'true', 'yes', 'on'].includes(String(value).toLowerCase());
}

let JWT_SECRET = process.env.JWT_SECRET || '';
if (!JWT_SECRET) {
  if (isProduction) {
    throw new Error('JWT_SECRET is required in production. Set it in server/.env');
  }
  // Dev/test only: a random secret means everyone is logged out on restart.
  JWT_SECRET = crypto.randomBytes(32).toString('hex');
  if (!isTest) {
    console.warn('[env] JWT_SECRET is not set; using a random one for this run. Set it in server/.env');
  }
}

const env = {
  NODE_ENV,
  isProduction,
  isTest,
  PORT: parseInt(process.env.PORT || '4000', 10),
  // Empty or "memory" = start a throwaway in-memory MongoDB (development only).
  MONGO_URI: (process.env.MONGO_URI || '').trim(),
  MONGO_DB_NAME: process.env.MONGO_DB_NAME || 'pyq_heatmap',
  // Optional comma-separated DNS servers for mongodb+srv lookups (e.g. 8.8.8.8,1.1.1.1).
  DNS_SERVERS: (process.env.DNS_SERVERS || '').split(',').map((s) => s.trim()).filter(Boolean),
  JWT_SECRET,
  JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN || '7d',
  // Code a class representative must enter on the signup page to get the CR role.
  CR_SIGNUP_CODE: process.env.CR_SIGNUP_CODE || '',
  ML_SERVICE_URL: (process.env.ML_SERVICE_URL || 'http://localhost:8000').replace(/\/+$/, ''),
  ML_API_KEY: process.env.ML_API_KEY || '',
  ML_TIMEOUT_MS: parseInt(process.env.ML_TIMEOUT_MS || '8000', 10),
  // Auto-tags below this confidence are saved but flagged "needs review".
  ML_REVIEW_THRESHOLD: parseFloat(process.env.ML_REVIEW_THRESHOLD || '0.4'),
  CLIENT_ORIGIN: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
  // Seed the sample subject + questions when the database has no subjects yet.
  AUTO_SEED: bool(process.env.AUTO_SEED, true),
  SEED_DEMO_USERS: bool(process.env.SEED_DEMO_USERS, true),
  // Serve client/dist from Express (single-service deployments).
  SERVE_CLIENT: bool(process.env.SERVE_CLIENT, isProduction),
  MAX_UPLOAD_MB: parseFloat(process.env.MAX_UPLOAD_MB || '2'),
};

module.exports = env;
