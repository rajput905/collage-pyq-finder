const Trie = require('../src/dsa/Trie');

describe('Trie', () => {
  const trie = new Trie();
  trie.insert('semaphore', 'q1');
  trie.insert('semaphore', 'q2');
  trie.insert('semaphores', 'q3');
  trie.insert('segmentation', 'q4');
  trie.insert('scheduling', 'q5');

  test('finds exact words', () => {
    expect(trie.has('semaphore')).toBe(true);
    expect(trie.has('sema')).toBe(false);
    expect(trie.wordCount).toBe(4);
  });

  test('suggests completions, most used first', () => {
    const s = trie.suggest('se');
    expect(s.map((x) => x.word)).toEqual(['semaphore', 'semaphores', 'segmentation']);
    expect(s[0].count).toBe(2);
  });

  test('respects the limit and unknown prefixes', () => {
    expect(trie.suggest('s', 2)).toHaveLength(2);
    expect(trie.suggest('xyz')).toEqual([]);
    expect(trie.suggest('')).toEqual([]);
  });

  test('ranks by context when withinIds is given', () => {
    const s = trie.suggest('se', 5, new Set(['q4']));
    expect(s).toEqual([{ word: 'segmentation', count: 1 }]);
  });

  test('collects ids for a word and for a prefix', () => {
    expect([...trie.idsForWord('semaphore')].sort()).toEqual(['q1', 'q2']);
    expect([...trie.idsForPrefix('sema')].sort()).toEqual(['q1', 'q2', 'q3']);
    expect(trie.idsForPrefix('zzz').size).toBe(0);
  });
});
