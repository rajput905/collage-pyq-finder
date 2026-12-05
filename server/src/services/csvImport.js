const crypto = require('crypto');
const { parse } = require('csv-parse/sync');
const { Question, Topic } = require('../models');
const { normalizeExamType, EXAM_TYPES } = require('../utils/examTypes');
const { textKey } = require('../utils/text');
const { badRequest } = require('../utils/httpError');
const env = require('../config/env');
const ml = require('./mlClient');
const { subjectDataChanged } = require('./dataChanged');

const MAX_ROWS = 2000;

// Accepted header names (lowercased, spaces/dashes -> underscores).
const HEADER_ALIASES = {
  question_text: ['question_text', 'question', 'text', 'questions', 'question_statement'],
  exam_year: ['exam_year', 'year', 'examyear'],
  exam_type: ['exam_type', 'exam', 'type', 'examtype', 'paper', 'paper_type'],
  marks: ['marks', 'mark', 'max_marks'],
  unit: ['unit', 'unit_no', 'unit_number'],
  topic: ['topic', 'topic_name', 'chapter'],
  question_no: ['question_no', 'q_no', 'qno', 'question_number', 'no'],
};

function canonicalHeader(h) {
  const k = String(h || '')
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_')
    .replace(/[^a-z0-9_]/g, '');
  for (const [canon, aliases] of Object.entries(HEADER_ALIASES)) if (aliases.includes(k)) return canon;
  return k;
}

function parseCsv(buffer) {
  let records;
  try {
    records = parse(buffer, {
      bom: true,
      columns: (headers) => headers.map(canonicalHeader),
      skip_empty_lines: true,
      trim: true,
      relax_column_count: true,
      relax_quotes: true,
    });
  } catch (err) {
    throw badRequest(`Could not read the CSV file: ${err.message}`);
  }
  if (!records.length) throw badRequest('The CSV file has no data rows.');
  if (!('question_text' in records[0])) {
    throw badRequest('The CSV needs a "question_text" column. Download the template to see the format.');
  }
  if (records.length > MAX_ROWS) throw badRequest(`Too many rows (${records.length}). Upload at most ${MAX_ROWS} per file.`);
  return records;
}

/**
 * Validates rows, auto-tags rows without a topic through the ML service,
 * skips duplicates and inserts the rest.
 *
 * @param {object} opts
 * @param {Buffer|string} opts.buffer  CSV content
 * @param {object} opts.subject  Subject document
 * @param {object} [opts.user]  uploader
 * @param {boolean} [opts.useMl=true]
 */
async function importQuestions({ buffer, subject, user, useMl = true }) {
  const records = parseCsv(buffer);
  const topics = await Topic.find({ subject: subject._id }).lean();
  const topicByName = new Map(topics.map((t) => [t.name.trim().toLowerCase(), t]));
  const thisYear = new Date().getFullYear();

  const errors = [];
  const warnings = [];
  const rows = [];

  records.forEach((rec, i) => {
    const rowNo = i + 2; // +1 header, +1 one-based
    const text = (rec.question_text || '').replace(/\s+/g, ' ').trim();
    if (text.length < 5) return errors.push({ row: rowNo, message: 'question_text is missing or too short' });

    const year = parseInt(rec.exam_year, 10);
    if (!year || year < 1990 || year > thisYear + 1) {
      return errors.push({ row: rowNo, message: `exam_year "${rec.exam_year || ''}" is not a valid year` });
    }

    const examType = normalizeExamType(rec.exam_type);
    if (!examType) {
      return errors.push({
        row: rowNo,
        message: `exam_type "${rec.exam_type || ''}" not recognised (use ${Object.values(EXAM_TYPES).join(', ')})`,
      });
    }

    let marks = null;
    if (rec.marks !== undefined && rec.marks !== '') {
      marks = Number(rec.marks);
      if (!Number.isFinite(marks) || marks < 0 || marks > 100) {
        return errors.push({ row: rowNo, message: `marks "${rec.marks}" must be a number from 0 to 100` });
      }
    }

    let unit = null;
    if (rec.unit !== undefined && rec.unit !== '') {
      unit = parseInt(String(rec.unit).replace(/[^0-9]/g, ''), 10) || null;
      if (!unit) warnings.push({ row: rowNo, message: `unit "${rec.unit}" ignored (expected a number)` });
    }

    let topic = null;
    const topicName = (rec.topic || '').trim();
    if (topicName) {
      topic = topicByName.get(topicName.toLowerCase()) || null;
      if (!topic) warnings.push({ row: rowNo, message: `Unknown topic "${topicName}", auto-tagging instead` });
      else if (unit && unit !== topic.unit) {
        warnings.push({ row: rowNo, message: `Topic "${topic.name}" is in Unit ${topic.unit}, not Unit ${unit}; using Unit ${topic.unit}` });
      }
    }

    rows.push({ rowNo, text, year, examType, marks, unit, topic, questionNo: (rec.question_no || '').trim() || undefined });
  });

  // De-duplicate within the file and against what is already stored.
  const existing = await Question.find({ subject: subject._id }).select('textKey examYear examType').lean();
  const seen = new Set(existing.map((q) => `${q.textKey}|${q.examYear}|${q.examType}`));
  const fresh = [];
  let duplicates = 0;
  for (const r of rows) {
    const key = `${textKey(r.text)}|${r.year}|${r.examType}`;
    if (seen.has(key)) {
      duplicates += 1;
      continue;
    }
    seen.add(key);
    fresh.push(r);
  }

  // Auto-tag rows that have no (known) topic.
  const needTag = fresh.filter((r) => !r.topic);
  let mlAvailable = null;
  let autoTagged = 0;
  if (needTag.length && useMl) {
    const items = needTag.map((r) => {
      const item = { text: r.text };
      if (r.unit) {
        const inUnit = topics.filter((t) => t.unit === r.unit).map((t) => t.name);
        if (inUnit.length) item.candidates = inUnit;
      }
      if (!item.candidates) item.candidates = topics.map((t) => t.name);
      return item;
    });
    const predictions = await ml.tag(subject.code, items);
    mlAvailable = Boolean(predictions);
    if (predictions) {
      needTag.forEach((r, idx) => {
        const p = predictions[idx];
        const t = p && p.topic ? topicByName.get(String(p.topic).toLowerCase()) : null;
        if (t) {
          r.topic = t;
          r.ml = { confidence: p.confidence };
          autoTagged += 1;
        }
      });
    }
  }

  const batchId = crypto.randomUUID();
  const docs = fresh.map((r) => {
    const fromMl = Boolean(r.ml);
    return {
      subject: subject._id,
      topic: r.topic ? r.topic._id : null,
      unit: r.topic ? r.topic.unit : r.unit,
      text: r.text,
      textKey: textKey(r.text),
      marks: r.marks,
      examYear: r.year,
      examType: r.examType,
      questionNo: r.questionNo,
      topicSource: r.topic ? (fromMl ? 'ml' : 'manual') : 'none',
      mlConfidence: fromMl ? r.ml.confidence : null,
      needsReview: !r.topic || (fromMl && r.ml.confidence < env.ML_REVIEW_THRESHOLD),
      uploadBatch: batchId,
      uploadedBy: user ? user._id : undefined,
    };
  });

  if (docs.length) await Question.insertMany(docs);
  subjectDataChanged(subject._id);

  return {
    batchId: docs.length ? batchId : null,
    totalRows: records.length,
    inserted: docs.length,
    duplicates,
    skipped: errors.length,
    autoTagged,
    needsReview: docs.filter((d) => d.needsReview).length,
    mlAvailable,
    errors,
    warnings,
  };
}

module.exports = { importQuestions, parseCsv, MAX_ROWS };
