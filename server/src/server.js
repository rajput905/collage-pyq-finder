const env = require('./config/env');
const { connectDB, disconnectDB, describeConnectionError } = require('./config/db');
const { createApp } = require('./app');
const { seedIfEmpty } = require('../seed/seed');
const ml = require('./services/mlClient');

async function start() {
  let dbInfo;
  try {
    dbInfo = await connectDB();
  } catch (err) {
    const { message, hints } = describeConnectionError(err);
    console.error(`\n[db] Could not connect to MongoDB: ${message}`);
    hints.forEach((h) => console.error(`[db] Hint: ${h}`));
    process.exit(1);
  }
  console.log(
    dbInfo.usingMemory
      ? '[db] Using a temporary in-memory MongoDB (data resets on restart). Set MONGO_URI in server/.env to keep data.'
      : `[db] Connected to MongoDB (database "${env.MONGO_DB_NAME}")`
  );

  if (env.AUTO_SEED) {
    const seeded = await seedIfEmpty({ log: (m) => console.log(`[seed] ${m}`) });
    if (!seeded) console.log('[seed] Database already has subjects, skipping sample data');
  }

  const app = createApp();
  const server = app.listen(env.PORT, () => {
    console.log(`[api] Server running on http://localhost:${env.PORT}  (health: /api/health)`);
  });

  ml.health().then((h) =>
    console.log(h ? `[ml] ML service reachable at ${env.ML_SERVICE_URL}` : `[ml] ML service not reachable at ${env.ML_SERVICE_URL} (auto-tagging off until it starts)`)
  );

  const shutdown = async (signal) => {
    console.log(`\n[api] ${signal} received, shutting down`);
    server.close();
    await disconnectDB().catch(() => {});
    process.exit(0);
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

start();
