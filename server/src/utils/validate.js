const mongoose = require('mongoose');
const { badRequest } = require('./httpError');

function requireObjectId(value, name = 'id') {
  if (!value || !mongoose.isValidObjectId(value)) throw badRequest(`A valid ${name} is required`);
  return String(value);
}

function optionalInt(value, name, { min = -Infinity, max = Infinity } = {}) {
  if (value === undefined || value === null || value === '') return undefined;
  const n = Number(value);
  if (!Number.isInteger(n) || n < min || n > max) throw badRequest(`${name} must be a whole number from ${min} to ${max}`);
  return n;
}

function requireNumber(value, name, { min = -Infinity, max = Infinity } = {}) {
  const n = Number(value);
  if (value === undefined || value === null || value === '' || !Number.isFinite(n) || n < min || n > max) {
    throw badRequest(`${name} must be a number from ${min} to ${max}`);
  }
  return n;
}

function cleanString(value, name, { required = false, min = 0, max = 500 } = {}) {
  const s = typeof value === 'string' ? value.trim() : '';
  if (!s) {
    if (required) throw badRequest(`${name} is required`);
    return undefined;
  }
  if (s.length < min) throw badRequest(`${name} must be at least ${min} characters`);
  if (s.length > max) throw badRequest(`${name} must be at most ${max} characters`);
  return s;
}

module.exports = { requireObjectId, optionalInt, requireNumber, cleanString };
