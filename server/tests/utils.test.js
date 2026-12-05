const { normalizeExamType } = require('../src/utils/examTypes');
const { tokenize, textKey } = require('../src/utils/text');

describe('normalizeExamType', () => {
  test.each([
    ['Mid-Term 1', 'MID1'],
    ['mid term 2', 'MID2'],
    ['MST-II', 'MID2'],
    ['Minor 1', 'MID1'],
    ['End-Sem', 'ENDSEM'],
    ['End Semester', 'ENDSEM'],
    ['final', 'ENDSEM'],
    ['ENDSEM', 'ENDSEM'],
    ['quiz', null],
    ['', null],
  ])('%s -> %s', (input, expected) => {
    expect(normalizeExamType(input)).toBe(expected);
  });
});

describe('text helpers', () => {
  test('tokenize drops stopwords and short words', () => {
    expect(tokenize('Explain the Round Robin algorithm with an example.')).toEqual(['round', 'robin', 'algorithm']);
  });
  test('textKey normalises punctuation and case', () => {
    expect(textKey('What is a Deadlock?')).toBe(textKey('what is a deadlock'));
  });
});
