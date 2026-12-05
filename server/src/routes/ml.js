const express = require('express');
const { Subject, Question } = require('../models');
const { requireAuth, requireRole } = require('../middleware/auth');
const { notFound, HttpError, badRequest } = require('../utils/httpError');
const { requireObjectId } = require('../utils/validate');
const ml = require('../services/mlClient');

const router = express.Router();
router.use(requireAuth);

// GET /api/ml/status
router.get('/status', async (_req, res) => {
  const health = await ml.health();
  res.json({ available: Boolean(health), ...(health || {}) });
});

// POST /api/ml/retrain {subject}  (CR/admin)
// Sends every hand-tagged question of the subject to the ML service, which
// retrains that subject's classifier (on top of its bundled training CSV).
router.post('/retrain', requireRole('cr', 'admin'), async (req, res) => {
  const subject = await Subject.findById(requireObjectId(req.body.subject, 'subject id'));
  if (!subject) throw notFound('Subject not found');
  const questions = await Question.find({ subject: subject._id, topic: { $ne: null }, topicSource: 'manual' })
    .populate('topic', 'name')
    .select('text topic')
    .lean();
  const samples = questions.filter((q) => q.topic).map((q) => ({ text: q.text, topic: q.topic.name }));
  if (samples.length < 5) throw badRequest('Need at least 5 hand-tagged questions to retrain');
  const r = await ml.train(subject.code, samples, true);
  if (!r.ok) {
    const detail = r.data && r.data.detail;
    throw new HttpError(r.status || 502, typeof detail === 'string' ? detail : 'Retraining failed');
  }
  res.json({ ...r.data, samplesSent: samples.length });
});

module.exports = router;
