/**
 * Trie (prefix tree) used for search autocomplete.
 *
 * Every word of every question is inserted once. The node where a word ends
 * remembers how many questions use that word and which question ids they are,
 * so a prefix like "sema" can be completed to "semaphore" / "semaphores"
 * in O(length of prefix + size of that subtree).
 */
class TrieNode {
  constructor() {
    this.children = new Map(); // char -> TrieNode
    this.word = null; // set when a word ends here
    this.ids = null; // Set of question ids containing this word
  }
}

class Trie {
  constructor() {
    this.root = new TrieNode();
    this.wordCount = 0;
  }

  insert(word, id) {
    if (!word) return;
    let node = this.root;
    for (const ch of word) {
      if (!node.children.has(ch)) node.children.set(ch, new TrieNode());
      node = node.children.get(ch);
    }
    if (!node.word) {
      node.word = word;
      node.ids = new Set();
      this.wordCount += 1;
    }
    if (id !== undefined && id !== null) node.ids.add(String(id));
  }

  /** Node for an exact prefix, or null. */
  _walk(prefix) {
    let node = this.root;
    for (const ch of prefix) {
      node = node.children.get(ch);
      if (!node) return null;
    }
    return node;
  }

  has(word) {
    const node = this._walk(word);
    return Boolean(node && node.word);
  }

  /** Every word in the subtree under `node` (iterative DFS). */
  _collectNodes(node) {
    const out = [];
    const stack = [node];
    while (stack.length) {
      const cur = stack.pop();
      if (cur.word) out.push(cur);
      for (const child of cur.children.values()) stack.push(child);
    }
    return out;
  }

  /**
   * Completions for a prefix, most used words first. If `withinIds` is given,
   * a word is ranked by how many of those questions contain it.
   * @returns {{word: string, count: number}[]}
   */
  suggest(prefix, limit = 8, withinIds = null) {
    if (!prefix) return [];
    const start = this._walk(prefix);
    if (!start) return [];
    let items = this._collectNodes(start).map((n) => {
      let count = n.ids.size;
      // Context: only count questions that also contain the earlier words.
      if (withinIds) {
        count = 0;
        for (const id of n.ids) if (withinIds.has(id)) count += 1;
      }
      return { word: n.word, count };
    });
    if (withinIds) items = items.filter((i) => i.count > 0);
    return items
      .sort((a, b) => b.count - a.count || a.word.length - b.word.length || a.word.localeCompare(b.word))
      .slice(0, limit);
  }

  /** Question ids for one exact word. */
  idsForWord(word) {
    const node = this._walk(word);
    return node && node.word ? new Set(node.ids) : new Set();
  }

  /** Question ids for every word that starts with `prefix`. */
  idsForPrefix(prefix) {
    const start = this._walk(prefix);
    if (!start) return new Set();
    const ids = new Set();
    for (const n of this._collectNodes(start)) for (const id of n.ids) ids.add(id);
    return ids;
  }
}

module.exports = Trie;
