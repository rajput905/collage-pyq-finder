// Canonical exam types used in the database, with display labels.
const EXAM_TYPES = {
  MID1: 'Mid-Term 1',
  MID2: 'Mid-Term 2',
  ENDSEM: 'End-Sem',
};

const EXAM_TYPE_KEYS = Object.keys(EXAM_TYPES);

/**
 * Accepts the many ways people write exam types in a CSV
 * ("Mid Term 1", "mid-1", "MST1", "End Semester", "final"...) and returns
 * MID1 / MID2 / ENDSEM, or null if it cannot be recognised.
 */
function normalizeExamType(raw) {
  if (raw === undefined || raw === null) return null;
  const s = String(raw).toLowerCase().replace(/[^a-z0-9]/g, '');
  if (!s) return null;
  if (EXAM_TYPES[s.toUpperCase()]) return s.toUpperCase();

  const isEnd = /^(end|endsem|endsemester|endterm|final|finals|major|ese|semester|semesterexam|sem)/.test(s);
  if (isEnd) return 'ENDSEM';

  const isMid = /^(mid|midterm|midsem|mst|minor|sessional|ct|classtest|internal|test)/.test(s);
  if (isMid) {
    if (/(2|ii)$/.test(s)) return 'MID2';
    return 'MID1';
  }
  return null;
}

module.exports = { EXAM_TYPES, EXAM_TYPE_KEYS, normalizeExamType };
