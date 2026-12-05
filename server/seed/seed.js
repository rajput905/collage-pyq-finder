/**
 * Seeds the sample subject (Operating Systems), its topics, 12 sample papers
 * and demo accounts.
 *
 *   npm run seed           add sample data if the database has no subjects
 *   npm run seed:reset     wipe ALL app data and re-seed (asks no questions!)
 *
 * The server also calls seedIfEmpty() on start when AUTO_SEED=true.
 */
const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const env = require('../src/config/env');
const { User, Subject, Topic, Question, UserProgress } = require('../src/models');
const { importQuestions } = require('../src/services/csvImport');

const DATA_DIR = path.join(__dirname, 'data');

// Demo logins for local testing. Turn off with SEED_DEMO_USERS=false before
// deploying, or change/delete these accounts.
const DEMO_USERS = [
  { name: 'Demo Admin', email: 'admin@pyq.demo', role: 'admin' },
  { name: 'Demo CR', email: 'cr@pyq.demo', role: 'cr' },
  { name: 'Demo Student', email: 'student@pyq.demo', role: 'student' },
];
const DEMO_PASSWORD = 'Demo@1234';

async function seedUsers(log) {
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);
  const users = {};
  for (const u of DEMO_USERS) {
    let user = await User.findOne({ email: u.email });
    if (!user) {
      user = await User.create({ ...u, passwordHash });
      log(`created demo user ${u.email} (${u.role})`);
    }
    users[u.role] = user;
  }
  return users;
}

async function seedSubject(file, csvFile, uploader, log) {
  const def = JSON.parse(fs.readFileSync(path.join(DATA_DIR, file), 'utf8'));
  if (await Subject.exists({ code: def.code })) {
    log(`subject ${def.code} already exists, skipping`);
    return null;
  }
  const { topics, ...fields } = def;
  const subject = await Subject.create({ ...fields, createdBy: uploader && uploader._id });
  await Topic.insertMany(topics.map((t, i) => ({ ...t, subject: subject._id, order: i })));
  const result = await importQuestions({
    buffer: fs.readFileSync(path.join(DATA_DIR, csvFile)),
    subject,
    user: uploader,
    useMl: false,
  });
  log(`subject ${def.code}: ${topics.length} topics, ${result.inserted} questions`);
  if (result.errors.length) log(`  ${result.errors.length} rows skipped: ${JSON.stringify(result.errors.slice(0, 3))}`);
  return subject;
}

async function seedAll({ log = console.log } = {}) {
  const users = env.SEED_DEMO_USERS ? await seedUsers(log) : {};
  await seedSubject('subject-os.json', 'os-pyq-sample.csv', users.cr, log);
}

/** Seeds only when there are no subjects yet. Returns true if it seeded. */
async function seedIfEmpty({ log = console.log } = {}) {
  if ((await Subject.estimatedDocumentCount()) > 0) return false;
  log('empty database, adding the sample Operating Systems subject');
  await seedAll({ log });
  return true;
}

async function resetAll(log) {
  await Promise.all([
    UserProgress.deleteMany({}),
    Question.deleteMany({}),
    Topic.deleteMany({}),
    Subject.deleteMany({}),
    User.deleteMany({}),
  ]);
  log('cleared users, subjects, topics, questions and progress');
}

module.exports = { seedAll, seedIfEmpty, DEMO_USERS, DEMO_PASSWORD };

// CLI
if (require.main === module) {
  const { connectDB, disconnectDB } = require('../src/config/db');
  (async () => {
    const reset = process.argv.includes('--reset');
    const log = (m) => console.log(`[seed] ${m}`);
    const { usingMemory } = await connectDB();
    if (usingMemory) log('MONGO_URI is not set: seeding a temporary in-memory DB (this is only useful for testing)');
    if (reset) await resetAll(log);
    await Promise.all([User.init(), Subject.init(), Topic.init(), Question.init(), UserProgress.init()]);
    await seedAll({ log });
    await disconnectDB();
    log('done');
  })().catch(async (err) => {
    console.error('[seed] failed:', err.message);
    process.exitCode = 1;
  });
}
