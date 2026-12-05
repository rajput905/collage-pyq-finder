const express = require('express');
const { Subject } = require('../models');
const { requireAuth } = require('../middleware/auth');
const { notFound, badRequest } = require('../utils/httpError');
const { requireObjectId } = require('../utils/validate');
const { normalizeExamType } = require('../utils/examTypes');
const analytics = require('../services/analytics');

const router = express.Router();
router.use(requireAuth);

async function subjectFromQuery(req) {
  const id = requireObjectId(req.query.subject, 'subject id');
  if (!(await Subject.exists({ _id: id }))) throw notFound('Subject not found');
  return id;
}

// GET /api/analytics/heatmap?subject=&examType=&groupBy=topic|unit
router.get('/heatmap', async (req, res) => {
  const subject = await subjectFromQuery(req);
  let examType;
  if (req.query.examType) {
    examType = normalizeExamType(req.query.examType);
    if (!examType) throw badRequest('Unknown examType');
  }
  const groupBy = req.query.groupBy === 'unit' ? 'unit' : 'topic';
  res.json(await analytics.heatmap(subject, { examType, groupBy }));
});

// GET /api/analytics/frequency?subject=
router.get('/frequency', async (req, res) => {
  res.json(await analytics.topicFrequency(await subjectFromQuery(req)));
});

// GET /api/analytics/trend?subject=
router.get('/trend', async (req, res) => {
  res.json(await analytics.trend(await subjectFromQuery(req)));
});

// GET /api/analytics/summary?subject=
router.get('/summary', async (req, res) => {
  res.json(await analytics.summary(await subjectFromQuery(req)));
});

module.exports = router;
