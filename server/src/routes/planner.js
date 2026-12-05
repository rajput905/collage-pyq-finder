const express = require('express');
const { Subject, Question, UserProgress } = require('../models');
const { requireAuth } = require('../middleware/auth');
const { notFound } = require('../utils/httpError');
const { requireObjectId, requireNumber } = require('../utils/validate');
const analytics = require('../services/analytics');
const { buildPlan } = require('../services/planner');

const router = express.Router();
router.use(requireAuth);

// POST /api/planner/generate {subject, hoursPerWeek, weeks}
router.post('/generate', async (req, res) => {
  const subject = requireObjectId(req.body.subject, 'subject id');
  if (!(await Subject.exists({ _id: subject }))) throw notFound('Subject not found');
  const hoursPerWeek = requireNumber(req.body.hoursPerWeek, 'hoursPerWeek', { min: 1, max: 80 });
  const weeks = Math.round(requireNumber(req.body.weeks, 'weeks', { min: 1, max: 26 }));

  const [frequency, progressRows] = await Promise.all([
    analytics.topicFrequency(subject),
    UserProgress.find({ user: req.user._id, subject }).lean(),
  ]);
  const progressByTopic = Object.fromEntries(progressRows.map((r) => [String(r.topic), r.status]));
  const plan = buildPlan({ frequency, progressByTopic, hoursPerWeek, weeks });

  // Attach a few recent PYQs to practise for each planned topic.
  const plannedIds = [...new Set(plan.weeks.flatMap((w) => w.items.map((i) => i.topicId)))];
  const questions = await Question.find({ topic: { $in: plannedIds } })
    .sort({ examYear: -1 })
    .select('text examYear examType marks topic textKey')
    .lean();
  const practice = new Map(); // topicId -> unique questions
  for (const q of questions) {
    const k = String(q.topic);
    if (!practice.has(k)) practice.set(k, []);
    const list = practice.get(k);
    if (list.length < 3 && !list.some((x) => x.textKey === q.textKey)) list.push(q);
  }
  plan.practice = Object.fromEntries(
    [...practice.entries()].map(([k, list]) => [k, list.map(({ textKey, topic, ...rest }) => rest)])
  );
  res.json(plan);
});

module.exports = router;
