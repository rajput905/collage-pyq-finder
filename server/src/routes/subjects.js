const express = require('express');
const { Subject, Topic, Question, UserProgress } = require('../models');
const { requireAuth, requireRole } = require('../middleware/auth');
const { badRequest, notFound } = require('../utils/httpError');
const { cleanString, optionalInt, requireObjectId } = require('../utils/validate');
const { subjectDataChanged } = require('../services/dataChanged');

const router = express.Router();
router.use(requireAuth);

function parseTopicInput(t, idx) {
  const name = cleanString(t && t.name, `Topic ${idx + 1} name`, { required: true, max: 120 });
  const unit = optionalInt(t.unit, `Unit of "${name}"`, { min: 1, max: 20 });
  if (!unit) throw badRequest(`Unit of "${name}" is required`);
  let estimatedHours = 4;
  if (t.estimatedHours !== undefined && t.estimatedHours !== '') {
    estimatedHours = Number(t.estimatedHours);
    if (!Number.isFinite(estimatedHours) || estimatedHours < 0.5 || estimatedHours > 100) {
      throw badRequest(`Hours for "${name}" must be between 0.5 and 100`);
    }
  }
  return { name, unit, estimatedHours };
}

// GET /api/subjects  (with topic and question counts)
router.get('/', async (_req, res) => {
  const subjects = await Subject.find().sort({ name: 1 }).lean();
  const [topicCounts, questionCounts] = await Promise.all([
    Topic.aggregate([{ $group: { _id: '$subject', n: { $sum: 1 }, units: { $addToSet: '$unit' } } }]),
    Question.aggregate([{ $group: { _id: '$subject', n: { $sum: 1 } } }]),
  ]);
  const tc = new Map(topicCounts.map((r) => [String(r._id), r]));
  const qc = new Map(questionCounts.map((r) => [String(r._id), r.n]));
  res.json({
    subjects: subjects.map((s) => ({
      ...s,
      topicCount: tc.get(String(s._id))?.n || 0,
      unitCount: tc.get(String(s._id))?.units.length || 0,
      questionCount: qc.get(String(s._id)) || 0,
    })),
  });
});

// GET /api/subjects/:id  (with topics)
router.get('/:id', async (req, res) => {
  const id = requireObjectId(req.params.id, 'subject id');
  const subject = await Subject.findById(id).lean();
  if (!subject) throw notFound('Subject not found');
  const topics = await Topic.find({ subject: id }).sort({ unit: 1, order: 1, name: 1 }).lean();
  res.json({ subject: { ...subject, topics } });
});

// POST /api/subjects  (CR/admin) body: {name, code, branch, semester, description, topics:[{name, unit, estimatedHours}]}
router.post('/', requireRole('cr', 'admin'), async (req, res) => {
  const name = cleanString(req.body.name, 'Subject name', { required: true, max: 120 });
  const code = cleanString(req.body.code, 'Subject code', { required: true, max: 20 }).toUpperCase();
  if (!/^[A-Z0-9_-]+$/.test(code)) throw badRequest('Subject code may only use letters, numbers, - and _');
  const topicsInput = Array.isArray(req.body.topics) ? req.body.topics : [];
  if (!topicsInput.length) throw badRequest('Add at least one topic (with its unit)');
  const topics = topicsInput.map(parseTopicInput);
  const names = new Set();
  for (const t of topics) {
    const k = t.name.toLowerCase();
    if (names.has(k)) throw badRequest(`Topic "${t.name}" is listed twice`);
    names.add(k);
  }
  if (await Subject.exists({ code })) throw badRequest(`A subject with code ${code} already exists`);

  const subject = await Subject.create({
    name,
    code,
    branch: cleanString(req.body.branch, 'Branch', { max: 60 }) || 'BTech',
    semester: optionalInt(req.body.semester, 'Semester', { min: 1, max: 10 }),
    description: cleanString(req.body.description, 'Description', { max: 500 }),
    createdBy: req.user._id,
  });
  const created = await Topic.insertMany(topics.map((t, i) => ({ ...t, subject: subject._id, order: i })));
  res.status(201).json({ subject: { ...subject.toObject(), topics: created } });
});

// PATCH /api/subjects/:id  (CR/admin)
router.patch('/:id', requireRole('cr', 'admin'), async (req, res) => {
  const id = requireObjectId(req.params.id, 'subject id');
  const subject = await Subject.findById(id);
  if (!subject) throw notFound('Subject not found');
  if (req.body.name !== undefined) subject.name = cleanString(req.body.name, 'Subject name', { required: true, max: 120 });
  if (req.body.branch !== undefined) subject.branch = cleanString(req.body.branch, 'Branch', { max: 60 }) || 'BTech';
  if (req.body.semester !== undefined) subject.semester = optionalInt(req.body.semester, 'Semester', { min: 1, max: 10 });
  if (req.body.description !== undefined) subject.description = cleanString(req.body.description, 'Description', { max: 500 });
  await subject.save();
  res.json({ subject });
});

// DELETE /api/subjects/:id  (admin) removes the subject, its topics, questions and progress
router.delete('/:id', requireRole('admin'), async (req, res) => {
  const id = requireObjectId(req.params.id, 'subject id');
  const subject = await Subject.findById(id);
  if (!subject) throw notFound('Subject not found');
  const [q] = await Promise.all([
    Question.deleteMany({ subject: id }),
    Topic.deleteMany({ subject: id }),
    UserProgress.deleteMany({ subject: id }),
  ]);
  await subject.deleteOne();
  subjectDataChanged(id);
  res.json({ deleted: true, questionsDeleted: q.deletedCount });
});

// POST /api/subjects/:id/topics  (CR/admin)
router.post('/:id/topics', requireRole('cr', 'admin'), async (req, res) => {
  const id = requireObjectId(req.params.id, 'subject id');
  if (!(await Subject.exists({ _id: id }))) throw notFound('Subject not found');
  const t = parseTopicInput(req.body, 0);
  const count = await Topic.countDocuments({ subject: id });
  const topic = await Topic.create({ ...t, subject: id, order: count });
  subjectDataChanged(id);
  res.status(201).json({ topic });
});

// PATCH /api/subjects/topics/:topicId  (CR/admin)
router.patch('/topics/:topicId', requireRole('cr', 'admin'), async (req, res) => {
  const topicId = requireObjectId(req.params.topicId, 'topic id');
  const topic = await Topic.findById(topicId);
  if (!topic) throw notFound('Topic not found');
  if (req.body.name !== undefined) topic.name = cleanString(req.body.name, 'Topic name', { required: true, max: 120 });
  if (req.body.estimatedHours !== undefined) {
    const h = Number(req.body.estimatedHours);
    if (!Number.isFinite(h) || h < 0.5 || h > 100) throw badRequest('Hours must be between 0.5 and 100');
    topic.estimatedHours = h;
  }
  const unitChanged = req.body.unit !== undefined && Number(req.body.unit) !== topic.unit;
  if (unitChanged) topic.unit = optionalInt(req.body.unit, 'Unit', { min: 1, max: 20 });
  await topic.save();
  if (unitChanged) await Question.updateMany({ topic: topic._id }, { $set: { unit: topic.unit } });
  subjectDataChanged(topic.subject);
  res.json({ topic });
});

// DELETE /api/subjects/topics/:topicId  (CR/admin) its questions become untagged
router.delete('/topics/:topicId', requireRole('cr', 'admin'), async (req, res) => {
  const topicId = requireObjectId(req.params.topicId, 'topic id');
  const topic = await Topic.findById(topicId);
  if (!topic) throw notFound('Topic not found');
  const r = await Question.updateMany(
    { topic: topic._id },
    { $set: { topic: null, needsReview: true, topicSource: 'none', mlConfidence: null } }
  );
  await UserProgress.deleteMany({ topic: topic._id });
  await topic.deleteOne();
  subjectDataChanged(topic.subject);
  res.json({ deleted: true, questionsUntagged: r.modifiedCount });
});

module.exports = router;
