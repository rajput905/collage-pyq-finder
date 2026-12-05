const express = require('express');
const { Subject, Topic, Question } = require('../models');
const { requireAuth, requireRole } = require('../middleware/auth');
const { csvUpload } = require('../middleware/upload');
const { badRequest, notFound } = require('../utils/httpError');
const { requireObjectId, optionalInt, cleanString } = require('../utils/validate');
const { normalizeExamType, EXAM_TYPES } = require('../utils/examTypes');
const { escapeRegex } = require('../utils/text');
const { importQuestions } = require('../services/csvImport');
const { subjectDataChanged } = require('../services/dataChanged');
const ml = require('../services/mlClient');
const env = require('../config/env');

const router = express.Router();
router.use(requireAuth);

const CSV_TEMPLATE =
  'question_text,exam_year,exam_type,marks,unit,topic,question_no\n' +
  '"Explain the Round Robin scheduling algorithm with an example.",2025,End-Sem,10,2,CPU Scheduling,Q3\n' +
  '"What is a deadlock? State the necessary conditions for it.",2025,Mid-Term 2,5,3,,Q1\n';

async function loadSubject(id) {
  const subject = await Subject.findById(requireObjectId(id, 'subject id'));
  if (!subject) throw notFound('Subject not found');
  return subject;
}

async function loadTopicForSubject(topicId, subjectId) {
  const topic = await Topic.findById(requireObjectId(topicId, 'topic id'));
  if (!topic || String(topic.subject) !== String(subjectId)) throw badRequest('That topic does not belong to this subject');
  return topic;
}

function parseExamType(value, required) {
  if (value === undefined || value === null || value === '') {
    if (required) throw badRequest(`examType is required (${Object.keys(EXAM_TYPES).join(', ')})`);
    return undefined;
  }
  const t = normalizeExamType(value);
  if (!t) throw badRequest(`examType "${value}" not recognised`);
  return t;
}

// GET /api/questions/template.csv
router.get('/template.csv', (_req, res) => {
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="pyq-upload-template.csv"');
  res.send(CSV_TEMPLATE);
});

// GET /api/questions?subject=&examYear=&examType=&unit=&topic=&needsReview=&q=&page=&limit=
router.get('/', async (req, res) => {
  const subject = requireObjectId(req.query.subject, 'subject id');
  const filter = { subject };
  const year = optionalInt(req.query.examYear, 'examYear', { min: 1990, max: 2100 });
  if (year) filter.examYear = year;
  const examType = parseExamType(req.query.examType, false);
  if (examType) filter.examType = examType;
  const unit = optionalInt(req.query.unit, 'unit', { min: 1, max: 20 });
  if (unit) filter.unit = unit;
  if (req.query.topic === 'none') filter.topic = null;
  else if (req.query.topic) filter.topic = requireObjectId(req.query.topic, 'topic id');
  if (req.query.needsReview === 'true') filter.needsReview = true;
  if (req.query.q) filter.text = { $regex: escapeRegex(String(req.query.q).slice(0, 100)), $options: 'i' };

  const page = optionalInt(req.query.page, 'page', { min: 1, max: 100000 }) || 1;
  const limit = optionalInt(req.query.limit, 'limit', { min: 1, max: 200 }) || 20;

  const [items, total] = await Promise.all([
    Question.find(filter)
      .sort({ examYear: -1, examType: 1, questionNo: 1, createdAt: 1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate('topic', 'name unit')
      .lean(),
    Question.countDocuments(filter),
  ]);
  res.json({ items, total, page, pages: Math.max(1, Math.ceil(total / limit)), limit });
});

// POST /api/questions/suggest-topic  {subject, text, unit?}
router.post('/suggest-topic', async (req, res) => {
  const subject = await loadSubject(req.body.subject);
  const text = cleanString(req.body.text, 'Question text', { required: true, min: 5, max: 2000 });
  const unit = optionalInt(req.body.unit, 'unit', { min: 1, max: 20 });
  const topics = await Topic.find({ subject: subject._id }).lean();
  let candidates = topics.map((t) => t.name);
  if (unit) {
    const inUnit = topics.filter((t) => t.unit === unit).map((t) => t.name);
    if (inUnit.length) candidates = inUnit;
  }
  const preds = await ml.tag(subject.code, [{ text, candidates }]);
  if (!preds) return res.json({ available: false, suggestion: null });

  const byName = new Map(topics.map((t) => [t.name.toLowerCase(), t]));
  const p = preds[0] || {};
  const enrich = (x) => {
    const t = x && x.topic ? byName.get(String(x.topic).toLowerCase()) : null;
    return t ? { topicId: t._id, name: t.name, unit: t.unit, confidence: x.confidence } : null;
  };
  res.json({
    available: true,
    suggestion: enrich(p),
    alternatives: (p.alternatives || []).map(enrich).filter(Boolean),
  });
});

// POST /api/questions/upload  (CR/admin) multipart: file=<csv>, subject=<id>
router.post('/upload', requireRole('cr', 'admin'), csvUpload.single('file'), async (req, res) => {
  if (!req.file) throw badRequest('Choose a CSV file to upload (form field "file")');
  const subject = await loadSubject(req.body.subject);
  const result = await importQuestions({ buffer: req.file.buffer, subject, user: req.user });
  res.status(result.inserted ? 201 : 200).json(result);
});

// DELETE /api/questions/batch/:batchId  (CR/admin) undo one CSV upload
router.delete('/batch/:batchId', requireRole('cr', 'admin'), async (req, res) => {
  const batchId = String(req.params.batchId);
  const sample = await Question.findOne({ uploadBatch: batchId }).select('subject').lean();
  if (!sample) throw notFound('No questions found for that upload');
  const r = await Question.deleteMany({ uploadBatch: batchId });
  subjectDataChanged(sample.subject);
  res.json({ deleted: r.deletedCount });
});

// POST /api/questions  (CR/admin) add one question; no topic -> ML suggestion
router.post('/', requireRole('cr', 'admin'), async (req, res) => {
  const subject = await loadSubject(req.body.subject);
  const text = cleanString(req.body.text, 'Question text', { required: true, min: 5, max: 2000 });
  const examYear = optionalInt(req.body.examYear, 'examYear', { min: 1990, max: new Date().getFullYear() + 1 });
  if (!examYear) throw badRequest('examYear is required');
  const examType = parseExamType(req.body.examType, true);
  let marks = null;
  if (req.body.marks !== undefined && req.body.marks !== null && req.body.marks !== '') {
    marks = Number(req.body.marks);
    if (!Number.isFinite(marks) || marks < 0 || marks > 100) throw badRequest('marks must be from 0 to 100');
  }

  const doc = {
    subject: subject._id,
    text,
    examYear,
    examType,
    marks,
    questionNo: cleanString(req.body.questionNo, 'Question no.', { max: 20 }),
    uploadedBy: req.user._id,
    topicSource: 'none',
    needsReview: true,
  };

  if (req.body.topic) {
    const topic = await loadTopicForSubject(req.body.topic, subject._id);
    Object.assign(doc, { topic: topic._id, unit: topic.unit, topicSource: 'manual', needsReview: false });
  } else {
    const topics = await Topic.find({ subject: subject._id }).lean();
    const unit = optionalInt(req.body.unit, 'unit', { min: 1, max: 20 });
    doc.unit = unit || null;
    let candidates = topics.map((t) => t.name);
    if (unit && topics.some((t) => t.unit === unit)) candidates = topics.filter((t) => t.unit === unit).map((t) => t.name);
    const preds = await ml.tag(subject.code, [{ text, candidates }]);
    const p = preds && preds[0];
    const t = p && p.topic ? topics.find((x) => x.name.toLowerCase() === String(p.topic).toLowerCase()) : null;
    if (t) {
      Object.assign(doc, {
        topic: t._id,
        unit: t.unit,
        topicSource: 'ml',
        mlConfidence: p.confidence,
        needsReview: p.confidence < env.ML_REVIEW_THRESHOLD,
      });
    }
  }

  const question = await Question.create(doc);
  subjectDataChanged(subject._id);
  await question.populate('topic', 'name unit');
  res.status(201).json({ question });
});

// PATCH /api/questions/:id  (CR/admin) edit text/year/type/marks/topic or mark reviewed
router.patch('/:id', requireRole('cr', 'admin'), async (req, res) => {
  const question = await Question.findById(requireObjectId(req.params.id, 'question id'));
  if (!question) throw notFound('Question not found');

  if (req.body.text !== undefined) question.text = cleanString(req.body.text, 'Question text', { required: true, min: 5, max: 2000 });
  if (req.body.examYear !== undefined) question.examYear = optionalInt(req.body.examYear, 'examYear', { min: 1990, max: 2100 });
  if (req.body.examType !== undefined) question.examType = parseExamType(req.body.examType, true);
  if (req.body.marks !== undefined) {
    const m = req.body.marks === '' || req.body.marks === null ? null : Number(req.body.marks);
    if (m !== null && (!Number.isFinite(m) || m < 0 || m > 100)) throw badRequest('marks must be from 0 to 100');
    question.marks = m;
  }
  if (req.body.questionNo !== undefined) question.questionNo = cleanString(req.body.questionNo, 'Question no.', { max: 20 });

  if (req.body.topic !== undefined) {
    if (req.body.topic === null || req.body.topic === '') {
      Object.assign(question, { topic: null, topicSource: 'none', mlConfidence: null, needsReview: true });
    } else {
      const topic = await loadTopicForSubject(req.body.topic, question.subject);
      Object.assign(question, { topic: topic._id, unit: topic.unit, topicSource: 'manual', needsReview: false });
    }
  }
  // A CR confirming an auto-tag makes it a human-verified (manual) label.
  if (req.body.needsReview === false && question.topic) {
    question.needsReview = false;
    question.topicSource = 'manual';
  }

  await question.save();
  subjectDataChanged(question.subject);
  await question.populate('topic', 'name unit');
  res.json({ question });
});

// DELETE /api/questions/:id  (CR/admin)
router.delete('/:id', requireRole('cr', 'admin'), async (req, res) => {
  const question = await Question.findById(requireObjectId(req.params.id, 'question id'));
  if (!question) throw notFound('Question not found');
  await question.deleteOne();
  subjectDataChanged(question.subject);
  res.json({ deleted: true });
});

module.exports = router;
