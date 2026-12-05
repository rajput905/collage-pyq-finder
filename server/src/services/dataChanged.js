const searchIndex = require('./searchIndex');
const analytics = require('./analytics');

/**
 * Call after any change to a subject's questions or topics: drops that
 * subject's cached search Trie and cached analytics, so the next request
 * rebuilds them from the database.
 */
function subjectDataChanged(subjectId) {
  searchIndex.invalidate(subjectId);
  analytics.invalidate(subjectId);
}

module.exports = { subjectDataChanged };
