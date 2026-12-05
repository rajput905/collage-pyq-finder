const express = require('express');
const { requireAuth } = require('../middleware/auth');
const { requireObjectId, optionalInt } = require('../utils/validate');
const { normalizeExamType } = require('../utils/examTypes');
const searchIndex = require('../services/searchIndex');

const router = express.Router();
router.use(requireAuth);

// GET /api/search/suggest?subject=&q=   (Trie prefix autocomplete)
router.get('/suggest', async (req, res) => {
  const subject = requireObjectId(req.query.subject, 'subject id');
  const q = String(req.query.q || '').slice(0, 100);
  res.json(await searchIndex.suggest(subject, q));
});

// GET /api/search?subject=&q=&examYear=&examType=&unit=&topic=
router.get('/', async (req, res) => {
  const subject = requireObjectId(req.query.subject, 'subject id');
  const q = String(req.query.q || '').slice(0, 200);
  const filters = {
    examYear: optionalInt(req.query.examYear, 'examYear', { min: 1990, max: 2100 }),
    examType: req.query.examType ? normalizeExamType(req.query.examType) : undefined,
    unit: optionalInt(req.query.unit, 'unit', { min: 1, max: 20 }),
    topic: req.query.topic ? requireObjectId(req.query.topic, 'topic id') : undefined,
  };
  res.json(await searchIndex.search(subject, q, filters));
});

module.exports = router;
