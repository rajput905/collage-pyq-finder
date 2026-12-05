// Small text helpers shared by search, de-duplication and CSV import.

const STOPWORDS = new Set(
  (
    'a an and are as at be by for from has have how in into is it its of on or that the this to was were what when where which ' +
    'who why will with explain describe define discuss write short note notes give state list briefly brief detail details ' +
    'example examples suitable using use used between difference differentiate compare also any each following its their them ' +
    'these those your you can does do did not marks mark question answer neat diagram diagrams help'
  ).split(' ')
);

/** Lowercase words (letters/digits), length >= 2, without stopwords. */
function tokenize(text, { keepStopwords = false } = {}) {
  if (!text) return [];
  const words = String(text).toLowerCase().match(/[a-z0-9]+/g) || [];
  return words.filter((w) => w.length >= 2 && (keepStopwords || !STOPWORDS.has(w)));
}

/** A normalised key used to spot the same question asked again. */
function textKey(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function escapeRegex(s) {
  return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

module.exports = { STOPWORDS, tokenize, textKey, escapeRegex };
