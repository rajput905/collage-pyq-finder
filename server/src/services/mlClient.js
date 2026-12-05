const env = require('../config/env');

/**
 * Talks to the Python FastAPI service. Every function resolves to null
 * (instead of throwing) when the service is down, so uploads still work:
 * questions are then saved as "needs review" for a CR to tag by hand.
 */

function headers() {
  const h = { 'Content-Type': 'application/json' };
  if (env.ML_API_KEY) h['X-API-Key'] = env.ML_API_KEY;
  return h;
}

async function call(path, { method = 'GET', body, timeout = env.ML_TIMEOUT_MS } = {}) {
  try {
    const res = await fetch(`${env.ML_SERVICE_URL}${path}`, {
      method,
      headers: headers(),
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(timeout),
    });
    const data = await res.json().catch(() => null);
    return { ok: res.ok, status: res.status, data };
  } catch (err) {
    return { ok: false, status: 0, data: null, error: err.message };
  }
}

async function health() {
  const r = await call('/health', { timeout: 2500 });
  return r.ok ? r.data : null;
}

/**
 * Predict a topic for each item.
 * @param {string} subjectCode e.g. "OS"
 * @param {{text: string, candidates?: string[]}[]} items
 * @returns {Promise<null | {topic: string|null, confidence: number, alternatives: {topic:string, confidence:number}[]}[]>}
 */
async function tag(subjectCode, items) {
  if (!items.length) return [];
  const out = [];
  // Send in chunks so a large CSV does not hit request size limits.
  for (let i = 0; i < items.length; i += 200) {
    const chunk = items.slice(i, i + 200);
    const r = await call('/tag', { method: 'POST', body: { subject: subjectCode, items: chunk }, timeout: env.ML_TIMEOUT_MS * 2 });
    if (!r.ok || !r.data || !Array.isArray(r.data.predictions)) return null;
    out.push(...r.data.predictions);
  }
  return out;
}

async function train(subjectCode, samples, includeBase = true) {
  const r = await call('/train', {
    method: 'POST',
    body: { subject: subjectCode, samples, include_base: includeBase },
    timeout: 60000,
  });
  if (r.status === 0) return { ok: false, status: 503, data: { detail: 'ML service is not reachable' } };
  return r;
}

module.exports = { health, tag, train };
