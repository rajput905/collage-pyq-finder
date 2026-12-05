/**
 * API integration tests against a throwaway in-memory MongoDB.
 * The ML service is pointed at a closed port, so auto-tagging is "offline".
 */
process.env.NODE_ENV = 'test';
process.env.ML_SERVICE_URL = 'http://127.0.0.1:9';
process.env.CR_SIGNUP_CODE = 'TEST-CR';
process.env.SEED_DEMO_USERS = 'true';

const path = require('path');
const request = require('supertest');
const { connectDB, disconnectDB } = require('../src/config/db');
const { createApp } = require('../src/app');
const { seedAll, DEMO_PASSWORD } = require('../seed/seed');

let app;
let crToken;
let studentToken;
let subjectId;
let topics;

beforeAll(async () => {
  await connectDB('memory');
  await seedAll({ log: () => {} });
  app = createApp();
  const login = async (email) => (await request(app).post('/api/auth/login').send({ email, password: DEMO_PASSWORD })).body.token;
  crToken = await login('cr@pyq.demo');
  studentToken = await login('student@pyq.demo');
  const res = await request(app).get('/api/subjects').set('Authorization', `Bearer ${studentToken}`);
  subjectId = res.body.subjects[0]._id;
  topics = (await request(app).get(`/api/subjects/${subjectId}`).set('Authorization', `Bearer ${studentToken}`)).body.subject.topics;
});

afterAll(async () => {
  await disconnectDB();
});

const auth = (token) => ({ Authorization: `Bearer ${token}` });

describe('auth', () => {
  test('health check is public', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.db).toBe('connected');
  });

  test('signup as student, then /me', async () => {
    const res = await request(app).post('/api/auth/signup').send({ name: 'Asha', email: 'asha@test.in', password: 'secret123' });
    expect(res.status).toBe(201);
    expect(res.body.user.role).toBe('student');
    expect(res.body.user.passwordHash).toBeUndefined();
    const me = await request(app).get('/api/auth/me').set(auth(res.body.token));
    expect(me.body.user.email).toBe('asha@test.in');
  });

  test('duplicate email and weak password are rejected', async () => {
    expect((await request(app).post('/api/auth/signup').send({ name: 'Asha', email: 'asha@test.in', password: 'secret123' })).status).toBe(400);
    expect((await request(app).post('/api/auth/signup').send({ name: 'Ravi', email: 'ravi@test.in', password: 'short' })).status).toBe(400);
  });

  test('CR signup needs the right code', async () => {
    const bad = await request(app).post('/api/auth/signup').send({ name: 'Cr', email: 'cr1@test.in', password: 'secret123', role: 'cr', crCode: 'nope' });
    expect(bad.status).toBe(400);
    const ok = await request(app).post('/api/auth/signup').send({ name: 'Cr', email: 'cr1@test.in', password: 'secret123', role: 'cr', crCode: 'TEST-CR' });
    expect(ok.status).toBe(201);
    expect(ok.body.user.role).toBe('cr');
  });

  test('wrong password and missing token give 401', async () => {
    expect((await request(app).post('/api/auth/login').send({ email: 'cr@pyq.demo', password: 'wrong-pass1' })).status).toBe(401);
    expect((await request(app).get('/api/subjects')).status).toBe(401);
    expect((await request(app).get('/api/subjects').set(auth('not-a-token'))).status).toBe(401);
  });
});

describe('analytics', () => {
  test('heatmap has every topic and the seeded years', async () => {
    const res = await request(app).get('/api/analytics/heatmap').query({ subject: subjectId }).set(auth(studentToken));
    expect(res.status).toBe(200);
    expect(res.body.years).toEqual([2022, 2023, 2024, 2025]);
    expect(res.body.rows).toHaveLength(topics.length);
    const total = res.body.rows.reduce((s, r) => s + r.total.count, 0);
    expect(total).toBe(96);
  });

  test('unit heatmap filtered by exam type', async () => {
    const res = await request(app).get('/api/analytics/heatmap').query({ subject: subjectId, groupBy: 'unit', examType: 'Mid-Term 1' }).set(auth(studentToken));
    expect(res.status).toBe(200);
    const unit5 = res.body.rows.find((r) => r.unit === 5);
    expect(unit5.total.count).toBe(0); // mid-term 1 covers units 1-2 in the sample data
  });

  test('frequency is sorted by question count', async () => {
    const res = await request(app).get('/api/analytics/frequency').query({ subject: subjectId }).set(auth(studentToken));
    expect(res.body.totalPapers).toBe(12);
    const counts = res.body.topics.map((t) => t.questionCount);
    expect(counts).toEqual([...counts].sort((a, b) => b - a));
  });

  test('summary and trend', async () => {
    const s = await request(app).get('/api/analytics/summary').query({ subject: subjectId }).set(auth(studentToken));
    expect(s.body.totalQuestions).toBe(96);
    const t = await request(app).get('/api/analytics/trend').query({ subject: subjectId }).set(auth(studentToken));
    expect(t.body.totals.reduce((a, b) => a + b, 0)).toBe(96);
  });
});

describe('progress and planner', () => {
  test('status updates and the plan reacts', async () => {
    const topic = topics[0];
    const put = await request(app).put(`/api/progress/${topic._id}`).set(auth(studentToken)).send({ status: 'done' });
    expect(put.status).toBe(200);
    const list = await request(app).get('/api/progress').query({ subject: subjectId }).set(auth(studentToken));
    expect(list.body.counts.done).toBe(1);

    const plan = await request(app).post('/api/planner/generate').set(auth(studentToken)).send({ subject: subjectId, hoursPerWeek: 8, weeks: 3 });
    expect(plan.status).toBe(200);
    expect(plan.body.weeks).toHaveLength(3);
    const planned = plan.body.weeks.flatMap((w) => w.items.map((i) => i.topicId));
    expect(planned).not.toContain(String(topic._id));
    plan.body.weeks.forEach((w) => expect(w.hoursUsed).toBeLessThanOrEqual(8));
  });

  test('invalid input is rejected', async () => {
    expect((await request(app).put(`/api/progress/${topics[0]._id}`).set(auth(studentToken)).send({ status: 'maybe' })).status).toBe(400);
    expect((await request(app).post('/api/planner/generate').set(auth(studentToken)).send({ subject: subjectId, hoursPerWeek: 0, weeks: 3 })).status).toBe(400);
  });
});

describe('search', () => {
  test('autocomplete returns completions', async () => {
    const res = await request(app).get('/api/search/suggest').query({ subject: subjectId, q: 'sema' }).set(auth(studentToken));
    expect(res.body.words.map((w) => w.word)).toContain('semaphore');
  });

  test('search groups repeated questions', async () => {
    const res = await request(app).get('/api/search').query({ subject: subjectId, q: 'banker' }).set(auth(studentToken));
    expect(res.body.total).toBeGreaterThan(0);
    expect(res.body.results[0].text).toMatch(/Banker/);
    expect(res.body.results[0].occurrences.length).toBe(res.body.results[0].timesAsked);
  });
});

describe('questions (CR)', () => {
  const csv = path.join(__dirname, '..', '..', 'docs', 'sample-data', 'os-2026-papers-untagged.csv');

  test('students cannot upload', async () => {
    // No file attached: the role check answers before the body is read, and a
    // streaming upload could be cut off mid-send (ECONNRESET) instead of seeing the 403.
    const res = await request(app).post('/api/questions/upload').set(auth(studentToken)).field('subject', subjectId);
    expect(res.status).toBe(403);
  });

  test('CSV upload works with the ML service offline, then undo', async () => {
    const res = await request(app).post('/api/questions/upload').set(auth(crToken)).field('subject', subjectId).attach('file', csv);
    expect(res.status).toBe(201);
    expect(res.body.inserted).toBe(13);
    expect(res.body.mlAvailable).toBe(false);
    expect(res.body.needsReview).toBe(13);

    const again = await request(app).post('/api/questions/upload').set(auth(crToken)).field('subject', subjectId).attach('file', csv);
    expect(again.body.inserted).toBe(0);
    expect(again.body.duplicates).toBe(13);

    // Cached analytics must refresh after the upload...
    const summary = async () => (await request(app).get('/api/analytics/summary').query({ subject: subjectId }).set(auth(studentToken))).body;
    expect((await summary()).totalQuestions).toBe(96 + 13);
    expect((await summary()).years).toContain(2026);

    const undo = await request(app).delete(`/api/questions/batch/${res.body.batchId}`).set(auth(crToken));
    expect(undo.body.deleted).toBe(13);
    // ...and again after undoing it.
    expect((await summary()).totalQuestions).toBe(96);
  });

  test('bad rows are reported, good rows still saved', async () => {
    const body = 'question_text,exam_year,exam_type,marks,unit,topic\n' +
      '"Explain paging with a diagram.",2026,End-Sem,10,4,Memory Allocation & Paging\n' +
      '"Bad year row",20x6,End-Sem,5,,\n' +
      '"Bad exam type row",2026,Quiz,5,,\n';
    const res = await request(app).post('/api/questions/upload').set(auth(crToken)).field('subject', subjectId)
      .attach('file', Buffer.from(body), { filename: 'mixed.csv', contentType: 'text/csv' });
    expect(res.body.inserted).toBe(1);
    expect(res.body.errors.map((e) => e.row)).toEqual([3, 4]);
  });

  test('non-CSV files are refused', async () => {
    const res = await request(app).post('/api/questions/upload').set(auth(crToken)).field('subject', subjectId)
      .attach('file', Buffer.from('hello'), { filename: 'notes.txt', contentType: 'text/plain' });
    expect(res.status).toBe(400);
  });

  test('add, retag and delete a single question', async () => {
    const created = await request(app).post('/api/questions').set(auth(crToken)).send({
      subject: subjectId, text: 'Explain thrashing in virtual memory.', examYear: 2026, examType: 'MID2', marks: 5,
    });
    expect(created.status).toBe(201);
    expect(created.body.question.needsReview).toBe(true); // ML offline -> untagged
    const topic = topics.find((t) => t.name.startsWith('Virtual Memory'));
    const patched = await request(app).patch(`/api/questions/${created.body.question._id}`).set(auth(crToken)).send({ topic: topic._id });
    expect(patched.body.question.topic.name).toBe(topic.name);
    expect(patched.body.question.needsReview).toBe(false);
    const del = await request(app).delete(`/api/questions/${created.body.question._id}`).set(auth(crToken));
    expect(del.body.deleted).toBe(true);
  });

  test('list supports filters and pagination', async () => {
    const res = await request(app).get('/api/questions').query({ subject: subjectId, examYear: 2025, limit: 5, page: 2 }).set(auth(studentToken));
    expect(res.status).toBe(200);
    expect(res.body.items.length).toBeLessThanOrEqual(5);
    expect(res.body.page).toBe(2);
    res.body.items.forEach((q) => expect(q.examYear).toBe(2025));
  });
});

describe('subjects (CR)', () => {
  test('create a subject with topics; students cannot', async () => {
    const body = { name: 'DBMS', code: 'dbms', semester: 4, topics: [{ name: 'SQL', unit: 1 }, { name: 'Normalization', unit: 2, estimatedHours: 5 }] };
    expect((await request(app).post('/api/subjects').set(auth(studentToken)).send(body)).status).toBe(403);
    const res = await request(app).post('/api/subjects').set(auth(crToken)).send(body);
    expect(res.status).toBe(201);
    expect(res.body.subject.code).toBe('DBMS');
    expect(res.body.subject.topics).toHaveLength(2);
    expect((await request(app).post('/api/subjects').set(auth(crToken)).send(body)).status).toBe(400);
  });

  test('unknown routes give a JSON 404', async () => {
    const res = await request(app).get('/api/does-not-exist');
    expect(res.status).toBe(404);
    expect(res.body.message).toMatch(/not found/i);
  });
});
