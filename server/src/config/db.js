const dns = require('dns');
const os = require('os');
const path = require('path');
const mongoose = require('mongoose');
const env = require('./env');

let memoryServer = null;

/**
 * Connects Mongoose. With MONGO_URI empty (or "memory") a throwaway in-memory
 * MongoDB is started, which is handy for a quick local demo: no install needed,
 * but every restart starts from an empty database (auto-seeded again).
 */
async function connectDB(uri = env.MONGO_URI) {
  let target = uri;
  let usingMemory = false;

  if (!target || target === 'memory') {
    if (env.isProduction) {
      throw new Error('MONGO_URI is required in production (e.g. your MongoDB Atlas connection string).');
    }
    let MongoMemoryServer;
    try {
      ({ MongoMemoryServer } = require('mongodb-memory-server-core'));
    } catch (err) {
      throw new Error('MONGO_URI is empty and mongodb-memory-server-core is not installed. Set MONGO_URI in server/.env');
    }
    // Keep the MongoDB binary inside server/node_modules/.cache (downloaded once, ~80 MB unpacked).
    process.env.MONGOMS_DOWNLOAD_DIR =
      process.env.MONGOMS_DOWNLOAD_DIR || path.join(__dirname, '..', '..', 'node_modules', '.cache', 'mongodb-memory-server');
    if (!env.isTest) console.log('[db] Starting a temporary in-memory MongoDB (the first run downloads MongoDB, which can take a few minutes)...');
    memoryServer = await MongoMemoryServer.create();
    target = memoryServer.getUri();
    usingMemory = true;
  }

  await ensureSrvResolvable(target);
  mongoose.set('strictQuery', true);
  await mongoose.connect(target, {
    dbName: env.MONGO_DB_NAME,
    serverSelectionTimeoutMS: 15000,
    // Keep a few connections open: a fresh TLS connection to Atlas costs a few hundred ms.
    minPoolSize: usingMemory ? 0 : 5,
    // The MongoDB driver loads `os` with a dynamic import(), which Jest's sandbox
    // cannot do; handing it over directly keeps tests (and bundlers) working.
    runtimeAdapters: { os },
  });
  return { usingMemory };
}

/**
 * "mongodb+srv://" addresses need a DNS SRV lookup. On some Windows machines
 * and home/ISP routers Node's resolver refuses SRV queries (querySrv
 * ECONNREFUSED) even though the browser works fine. If that happens we retry
 * with public DNS servers. DNS_SERVERS in .env overrides this.
 */
async function ensureSrvResolvable(uri) {
  if (!uri.startsWith('mongodb+srv://')) return;
  if (env.DNS_SERVERS.length) {
    dns.setServers(env.DNS_SERVERS);
    return;
  }
  let host;
  try {
    host = new URL(uri.replace(/^mongodb\+srv:\/\//, 'http://')).hostname;
  } catch {
    return; // let the driver report the bad URI
  }
  try {
    await dns.promises.resolveSrv(`_mongodb._tcp.${host}`);
  } catch (err) {
    const fallback = ['8.8.8.8', '1.1.1.1'];
    console.warn(`[db] DNS SRV lookup failed (${err.code}) with DNS ${dns.getServers().join(', ')}; retrying with ${fallback.join(', ')}`);
    dns.setServers(fallback);
  }
}

async function disconnectDB() {
  await mongoose.disconnect();
  if (memoryServer) {
    await memoryServer.stop();
    memoryServer = null;
  }
}

function describeConnectionError(err) {
  const msg = String((err && err.message) || err);
  const hints = [];
  if (/whitelist|IP|ReplicaSetNoPrimary|Server selection timed out|ETIMEOUT|ECONNREFUSED/i.test(msg)) {
    hints.push('If you use MongoDB Atlas: Network Access -> add your current IP (or 0.0.0.0/0 for testing).');
  }
  if (/auth|bad auth|Authentication failed/i.test(msg)) {
    hints.push('Check the username/password inside MONGO_URI (Atlas -> Database Access).');
  }
  if (/querySrv|ENOTFOUND|EREFUSED/i.test(msg)) {
    hints.push('DNS lookup for the mongodb+srv host failed. Check your internet connection / DNS.');
  }
  return { message: msg, hints };
}

module.exports = { connectDB, disconnectDB, describeConnectionError };
