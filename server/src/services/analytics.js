const mongoose = require('mongoose');
const { Question, Topic } = require('../models');

const toId = (id) => new mongoose.Types.ObjectId(String(id));

/**
 * Analytics only change when questions/topics change, so results are cached
 * per subject (cleared by services/dataChanged.js). This keeps pages fast on a
 * remote database such as a free MongoDB Atlas cluster. The TTL is a safety net
 * for edits made outside this server (e.g. the seed script).
 */
const CACHE_TTL_MS = 2 * 60 * 1000;
const cache = new Map(); // "subjectId|name|args" -> { promise, expires }

function cached(subjectId, name, args, compute) {
  const key = `${subjectId}|${name}|${JSON.stringify(args || {})}`;
  const hit = cache.get(key);
  if (hit && hit.expires > Date.now()) return hit.promise;
  const promise = compute().catch((err) => {
    cache.delete(key);
    throw err;
  });
  cache.set(key, { promise, expires: Date.now() + CACHE_TTL_MS });
  return promise;
}

function invalidate(subjectId) {
  if (!subjectId) return cache.clear();
  const prefix = `${subjectId}|`;
  for (const key of cache.keys()) if (key.startsWith(prefix)) cache.delete(key);
}
const paperKey = (year, examType) => `${year}|${examType}`;

/** Topics of a subject in syllabus order. */
function getTopics(subjectId) {
  return Topic.find({ subject: subjectId }).sort({ unit: 1, order: 1, name: 1 }).lean();
}

/**
 * Distinct papers (year + exam type) uploaded for a subject.
 * @returns {Promise<{year:number, examType:string}[]>}
 */
async function getPapers(subjectId, examType) {
  const match = { subject: toId(subjectId) };
  if (examType) match.examType = examType;
  const rows = await Question.aggregate([
    { $match: match },
    { $group: { _id: { year: '$examYear', examType: '$examType' } } },
    { $sort: { '_id.year': 1, '_id.examType': 1 } },
  ]);
  return rows.map((r) => ({ year: r._id.year, examType: r._id.examType }));
}

/**
 * Topic-by-year heatmap.
 * The aggregation pipeline groups questions by (topic, year) in one query;
 * a HashMap (JS Map) then turns those rows into a topic -> year -> count grid.
 */
async function computeHeatmap(subjectId, { examType, groupBy = 'topic' } = {}) {
  const match = { subject: toId(subjectId) };
  if (examType) match.examType = examType;

  const [rows, topics, papers] = await Promise.all([
    Question.aggregate([
      { $match: match },
      {
        $group: {
          _id: { topic: '$topic', year: '$examYear' },
          count: { $sum: 1 },
          marks: { $sum: { $ifNull: ['$marks', 0] } },
        },
      },
    ]),
    getTopics(subjectId),
    getPapers(subjectId, examType),
  ]);

  const years = [...new Set(papers.map((p) => p.year))].sort((a, b) => a - b);
  const papersPerYear = {};
  for (const p of papers) papersPerYear[p.year] = (papersPerYear[p.year] || 0) + 1;

  const topicById = new Map(topics.map((t) => [String(t._id), t]));

  // HashMap: rowKey -> { year -> {count, marks} }
  const grid = new Map();
  const bump = (key, year, count, marks) => {
    if (!grid.has(key)) grid.set(key, new Map());
    const cells = grid.get(key);
    const cell = cells.get(year) || { count: 0, marks: 0 };
    cell.count += count;
    cell.marks += marks;
    cells.set(year, cell);
  };

  for (const r of rows) {
    const topicId = r._id.topic ? String(r._id.topic) : null;
    const topic = topicId ? topicById.get(topicId) : null;
    let key;
    if (groupBy === 'unit') key = topic ? `unit-${topic.unit}` : 'unassigned';
    else key = topic ? topicId : 'unassigned';
    bump(key, r._id.year, r.count, r.marks);
  }

  let rowDefs;
  if (groupBy === 'unit') {
    const units = [...new Set(topics.map((t) => t.unit))].sort((a, b) => a - b);
    rowDefs = units.map((u) => ({
      id: `unit-${u}`,
      label: `Unit ${u}`,
      unit: u,
      topics: topics.filter((t) => t.unit === u).map((t) => t.name),
    }));
  } else {
    rowDefs = topics.map((t) => ({ id: String(t._id), label: t.name, unit: t.unit, topicId: String(t._id) }));
  }
  if (grid.has('unassigned')) rowDefs.push({ id: 'unassigned', label: 'Untagged questions', unit: null, unassigned: true });

  let max = { count: 0, marks: 0 };
  const result = rowDefs.map((def) => {
    const cells = {};
    const total = { count: 0, marks: 0 };
    let yearsAsked = 0;
    for (const y of years) {
      const c = (grid.get(def.id) && grid.get(def.id).get(y)) || { count: 0, marks: 0 };
      cells[y] = c;
      total.count += c.count;
      total.marks += c.marks;
      if (c.count > 0) yearsAsked += 1;
      max = { count: Math.max(max.count, c.count), marks: Math.max(max.marks, c.marks) };
    }
    return { ...def, cells, total, yearsAsked };
  });

  return { groupBy, examType: examType || null, years, papersPerYear, totalPapers: papers.length, max, rows: result };
}

/**
 * Per-topic frequency: how many questions, marks and distinct papers each
 * topic appeared in. Used by the frequency chart and the planner.
 */
async function computeTopicFrequency(subjectId) {
  const [rows, topics, papers] = await Promise.all([
    Question.aggregate([
      { $match: { subject: toId(subjectId), topic: { $ne: null } } },
      {
        $group: {
          _id: '$topic',
          questionCount: { $sum: 1 },
          totalMarks: { $sum: { $ifNull: ['$marks', 0] } },
          papers: { $addToSet: { year: '$examYear', examType: '$examType' } },
          years: { $addToSet: '$examYear' },
          lastAsked: { $max: '$examYear' },
        },
      },
    ]),
    getTopics(subjectId),
    getPapers(subjectId),
  ]);

  const stats = new Map(rows.map((r) => [String(r._id), r]));
  const totalPapers = papers.length;

  const items = topics.map((t) => {
    const s = stats.get(String(t._id));
    const papersAppeared = s ? new Set(s.papers.map((p) => paperKey(p.year, p.examType))).size : 0;
    return {
      topicId: String(t._id),
      name: t.name,
      unit: t.unit,
      estimatedHours: t.estimatedHours,
      questionCount: s ? s.questionCount : 0,
      totalMarks: s ? s.totalMarks : 0,
      papersAppeared,
      appearanceRate: totalPapers ? papersAppeared / totalPapers : 0,
      yearsAsked: s ? s.years.sort((a, b) => a - b) : [],
      lastAsked: s ? s.lastAsked : null,
    };
  });
  items.sort((a, b) => b.questionCount - a.questionCount || b.papersAppeared - a.papersAppeared || a.unit - b.unit);
  return { totalPapers, topics: items };
}

/** Year-wise trend: questions per unit per year (and totals). */
async function computeTrend(subjectId) {
  const [rows, topics, papers] = await Promise.all([
    Question.aggregate([
      { $match: { subject: toId(subjectId) } },
      {
        $group: {
          _id: { unit: '$unit', year: '$examYear' },
          count: { $sum: 1 },
          marks: { $sum: { $ifNull: ['$marks', 0] } },
        },
      },
    ]),
    getTopics(subjectId),
    getPapers(subjectId),
  ]);
  const years = [...new Set(papers.map((p) => p.year))].sort((a, b) => a - b);
  const units = [...new Set(topics.map((t) => t.unit))].sort((a, b) => a - b);

  const map = new Map(); // "unit|year" -> {count, marks}
  for (const r of rows) map.set(`${r._id.unit}|${r._id.year}`, r);

  const series = units.map((u) => ({
    unit: u,
    label: `Unit ${u}`,
    counts: years.map((y) => (map.get(`${u}|${y}`) || { count: 0 }).count),
    marks: years.map((y) => (map.get(`${u}|${y}`) || { marks: 0 }).marks),
  }));
  // Totals include untagged questions too (unit = null).
  const totals = years.map((y) => rows.filter((r) => r._id.year === y).reduce((sum, r) => sum + r.count, 0));
  return { years, series, totals };
}

/** Headline numbers for the dashboard. */
async function computeSummary(subjectId) {
  const sid = toId(subjectId);
  const [totalQuestions, needsReview, untagged, papers, topicCount, marksAgg] = await Promise.all([
    Question.countDocuments({ subject: sid }),
    Question.countDocuments({ subject: sid, needsReview: true }),
    Question.countDocuments({ subject: sid, topic: null }),
    getPapers(subjectId),
    Topic.countDocuments({ subject: sid }),
    Question.aggregate([{ $match: { subject: sid } }, { $group: { _id: '$unit', count: { $sum: 1 } } }]),
  ]);
  const years = [...new Set(papers.map((p) => p.year))].sort((a, b) => a - b);
  const examTypes = [...new Set(papers.map((p) => p.examType))];
  const questionsPerUnit = marksAgg
    .filter((r) => r._id !== null)
    .map((r) => ({ unit: r._id, count: r.count }))
    .sort((a, b) => a.unit - b.unit);
  return {
    totalQuestions,
    totalPapers: papers.length,
    papers,
    years,
    examTypes,
    topicCount,
    needsReview,
    untagged,
    questionsPerUnit,
  };
}

const heatmap = (subjectId, opts = {}) =>
  cached(String(subjectId), 'heatmap', { examType: opts.examType || null, groupBy: opts.groupBy || 'topic' }, () => computeHeatmap(subjectId, opts));
const topicFrequency = (subjectId) => cached(String(subjectId), 'frequency', null, () => computeTopicFrequency(subjectId));
const trend = (subjectId) => cached(String(subjectId), 'trend', null, () => computeTrend(subjectId));
const summary = (subjectId) => cached(String(subjectId), 'summary', null, () => computeSummary(subjectId));

module.exports = { heatmap, topicFrequency, trend, summary, getPapers, getTopics, invalidate };
