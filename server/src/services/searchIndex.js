const Trie = require('../dsa/Trie');
const { Question } = require('../models');
const { tokenize } = require('../utils/text');

/**
 * One Trie per subject, built lazily from the questions in the database and
 * thrown away whenever that subject's questions change.
 */
const indexes = new Map(); // subjectId -> Promise<{ trie, questions }>

async function buildIndex(subjectId) {
  const questions = await Question.find({ subject: subjectId }).select('_id text textKey').lean();
  const trie = new Trie();
  const byId = new Map();
  for (const q of questions) {
    const id = String(q._id);
    byId.set(id, q);
    for (const word of new Set(tokenize(q.text))) trie.insert(word, id);
  }
  return { trie, questions: byId };
}

function getIndex(subjectId) {
  const key = String(subjectId);
  if (!indexes.has(key)) {
    const p = buildIndex(key).catch((err) => {
      indexes.delete(key);
      throw err;
    });
    indexes.set(key, p);
  }
  return indexes.get(key);
}

function invalidate(subjectId) {
  if (subjectId) indexes.delete(String(subjectId));
  else indexes.clear();
}

/**
 * Scores question ids for a query. Each query word is matched as a prefix
 * ("sched" finds "scheduling"); questions that contain every word come first.
 * @returns {Map<string, number>} id -> number of query words matched
 */
function scoreIds(trie, words) {
  const scores = new Map();
  for (const w of words) {
    for (const id of trie.idsForPrefix(w)) scores.set(id, (scores.get(id) || 0) + 1);
  }
  return scores;
}

async function suggest(subjectId, query, limit = 8) {
  const words = tokenize(query, { keepStopwords: true });
  if (!words.length) return { words: [], questions: [] };
  const { trie, questions } = await getIndex(subjectId);
  const last = words[words.length - 1];

  // Rank completions of the last word by the questions that match the earlier words.
  const earlier = tokenize(words.slice(0, -1).join(' '));
  let context = null;
  for (const w of earlier) {
    const ids = trie.idsForPrefix(w);
    context = context ? new Set([...context].filter((id) => ids.has(id))) : ids;
  }
  let completions = trie.suggest(last, limit, context);
  if (!completions.length) completions = trie.suggest(last, limit);

  const meaningful = tokenize(query);
  const scores = scoreIds(trie, meaningful);
  const top = [...scores.entries()]
    .filter(([, s]) => s === meaningful.length)
    .slice(0, 200)
    .map(([id]) => questions.get(id))
    .filter(Boolean);

  // Same question asked in several papers: show it once.
  const seen = new Set();
  const uniqueQuestions = [];
  for (const q of top) {
    if (seen.has(q.textKey)) continue;
    seen.add(q.textKey);
    uniqueQuestions.push({ _id: q._id, text: q.text });
    if (uniqueQuestions.length >= 5) break;
  }
  return { words: completions, questions: uniqueQuestions };
}

/**
 * Full search. Returns questions grouped by identical text, so a question
 * repeated across years shows once with all its occurrences.
 */
async function search(subjectId, query, filters = {}, limit = 50) {
  const words = tokenize(query);
  if (!words.length) return { query, words, total: 0, results: [] };
  const { trie } = await getIndex(subjectId);
  const scores = scoreIds(trie, words);
  if (!scores.size) return { query, words, total: 0, results: [] };

  // Prefer questions matching all words; fall back to partial matches.
  const full = [...scores.entries()].filter(([, s]) => s === words.length);
  const chosen = full.length ? full : [...scores.entries()];
  const ids = chosen.map(([id]) => id);

  const mongoFilter = { _id: { $in: ids }, subject: subjectId };
  if (filters.examYear) mongoFilter.examYear = filters.examYear;
  if (filters.examType) mongoFilter.examType = filters.examType;
  if (filters.unit) mongoFilter.unit = filters.unit;
  if (filters.topic) mongoFilter.topic = filters.topic;

  const docs = await Question.find(mongoFilter).populate('topic', 'name unit').lean();

  const groups = new Map();
  for (const q of docs) {
    const score = scores.get(String(q._id)) || 0;
    const g = groups.get(q.textKey);
    const occurrence = { _id: q._id, examYear: q.examYear, examType: q.examType, marks: q.marks, questionNo: q.questionNo };
    if (!g) {
      groups.set(q.textKey, {
        _id: q._id,
        text: q.text,
        topic: q.topic,
        unit: q.unit,
        score,
        occurrences: [occurrence],
      });
    } else {
      g.occurrences.push(occurrence);
    }
  }
  const results = [...groups.values()]
    .map((g) => {
      g.occurrences.sort((a, b) => b.examYear - a.examYear || a.examType.localeCompare(b.examType));
      g.latestYear = g.occurrences[0].examYear;
      g.timesAsked = g.occurrences.length;
      return g;
    })
    .sort((a, b) => b.score - a.score || b.timesAsked - a.timesAsked || b.latestYear - a.latestYear);

  return { query, words, partial: !full.length, total: results.length, results: results.slice(0, limit) };
}

module.exports = { getIndex, invalidate, suggest, search };
