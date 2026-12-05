const express = require('express');
const { Topic, UserProgress } = require('../models');
const { PROGRESS_STATUSES } = require('../models/UserProgress');
const { requireAuth } = require('../middleware/auth');
const { badRequest, notFound } = require('../utils/httpError');
const { requireObjectId } = require('../utils/validate');

const router = express.Router();
router.use(requireAuth);

// GET /api/progress?subject=  -> status of every topic for the logged-in user
router.get('/', async (req, res) => {
  const subject = requireObjectId(req.query.subject, 'subject id');
  const [topics, rows] = await Promise.all([
    Topic.find({ subject }).sort({ unit: 1, order: 1, name: 1 }).lean(),
    UserProgress.find({ user: req.user._id, subject }).lean(),
  ]);
  const byTopic = new Map(rows.map((r) => [String(r.topic), r]));
  const progress = topics.map((t) => {
    const r = byTopic.get(String(t._id));
    return { topicId: t._id, name: t.name, unit: t.unit, status: r ? r.status : 'not_started', updatedAt: r ? r.updatedAt : null };
  });
  const counts = { not_started: 0, in_progress: 0, done: 0 };
  for (const p of progress) counts[p.status] += 1;
  res.json({ progress, counts, total: progress.length });
});

// PUT /api/progress/:topicId  {status}
router.put('/:topicId', async (req, res) => {
  const topicId = requireObjectId(req.params.topicId, 'topic id');
  const { status } = req.body;
  if (!PROGRESS_STATUSES.includes(status)) throw badRequest(`status must be one of: ${PROGRESS_STATUSES.join(', ')}`);
  const topic = await Topic.findById(topicId).lean();
  if (!topic) throw notFound('Topic not found');
  const doc = await UserProgress.findOneAndUpdate(
    { user: req.user._id, topic: topic._id },
    { $set: { status, subject: topic.subject } },
    { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true }
  ).lean();
  res.json({ topicId: topic._id, status: doc.status, updatedAt: doc.updatedAt });
});

module.exports = router;
