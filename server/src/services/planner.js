/**
 * Greedy weekly study planner.
 *
 * 1. Each topic gets a priority score from how often it is examined,
 *    scaled down by how far the student already is with it.
 * 2. Topics are sorted by priority (highest first).
 * 3. Weeks are filled greedily: keep taking the highest-priority topic that
 *    still needs hours until the week's hours are used up; a big topic can
 *    carry over into the next week.
 */

const PROGRESS_WEIGHT = { not_started: 1, in_progress: 0.6, done: 0 };
const REMAINING_SHARE = { not_started: 1, in_progress: 0.5, done: 0 };

const round1 = (n) => Math.round(n * 10) / 10;
// Plans are made in half-hour steps.
const toHalfHours = (n) => Math.ceil(n * 2) / 2;

/**
 * frequencyScore (0..1) = 0.6 x appearanceRate + 0.4 x questionShare
 *   appearanceRate = papers the topic appeared in / all papers
 *   questionShare  = topic's question count / the most-asked topic's count
 * priority = 100 x frequencyScore x progressWeight
 */
function scoreTopics(frequency, progressByTopic = {}) {
  const maxQuestions = Math.max(1, ...frequency.topics.map((t) => t.questionCount));
  return frequency.topics.map((t) => {
    const status = progressByTopic[t.topicId] || 'not_started';
    const questionShare = t.questionCount / maxQuestions;
    const frequencyScore = 0.6 * t.appearanceRate + 0.4 * questionShare;
    const priority = round1(100 * frequencyScore * PROGRESS_WEIGHT[status]);
    const remainingHours = status === 'done' ? 0 : toHalfHours(t.estimatedHours * REMAINING_SHARE[status]);
    return {
      ...t,
      status,
      frequencyScore: round1(frequencyScore * 100) / 100,
      progressWeight: PROGRESS_WEIGHT[status],
      priority,
      remainingHours,
    };
  });
}

/**
 * @param {object} args
 * @param {object} args.frequency  output of analytics.topicFrequency()
 * @param {object} args.progressByTopic  topicId -> status
 * @param {number} args.hoursPerWeek
 * @param {number} args.weeks
 */
function buildPlan({ frequency, progressByTopic, hoursPerWeek, weeks }) {
  const scored = scoreTopics(frequency, progressByTopic);
  const ranking = [...scored].sort(
    (a, b) => b.priority - a.priority || a.remainingHours - b.remainingHours || a.unit - b.unit || a.name.localeCompare(b.name)
  );

  // Greedy fill.
  const queue = ranking.filter((t) => t.remainingHours > 0).map((t) => ({ ...t, left: t.remainingHours, given: 0 }));
  const plan = [];
  for (let w = 1; w <= weeks; w += 1) {
    let capacity = hoursPerWeek;
    const items = [];
    while (capacity > 0 && queue.length) {
      const t = queue[0];
      const hours = Math.min(t.left, capacity);
      items.push({
        topicId: t.topicId,
        name: t.name,
        unit: t.unit,
        priority: t.priority,
        status: t.status,
        hours: round1(hours),
        continued: t.given > 0,
        finishes: hours >= t.left,
      });
      t.left = round1(t.left - hours);
      t.given = round1(t.given + hours);
      capacity = round1(capacity - hours);
      if (t.left <= 0) queue.shift();
    }
    plan.push({ week: w, items, hoursUsed: round1(hoursPerWeek - capacity), spareHours: capacity });
  }

  // Spare time: suggest PYQ practice on the most important topics.
  const revisionTopics = ranking.filter((t) => t.questionCount > 0).slice(0, 3).map((t) => ({ topicId: t.topicId, name: t.name }));
  for (const wk of plan) {
    if (wk.spareHours > 0) wk.revision = { hours: wk.spareHours, topics: revisionTopics };
  }

  const requiredHours = round1(ranking.reduce((s, t) => s + t.remainingHours, 0));
  const availableHours = round1(hoursPerWeek * weeks);
  const unscheduled = queue.map((t) => ({ topicId: t.topicId, name: t.name, unit: t.unit, priority: t.priority, hoursLeft: t.left }));
  const scheduledHours = round1(requiredHours - unscheduled.reduce((s, t) => s + t.hoursLeft, 0));

  return {
    settings: { hoursPerWeek, weeks },
    summary: {
      requiredHours,
      availableHours,
      scheduledHours,
      coverage: requiredHours ? Math.round((scheduledHours / requiredHours) * 100) : 100,
      topicsDone: scored.filter((t) => t.status === 'done').length,
      topicsTotal: scored.length,
      totalPapers: frequency.totalPapers,
    },
    weeks: plan,
    unscheduled,
    ranking,
  };
}

module.exports = { buildPlan, scoreTopics, PROGRESS_WEIGHT, REMAINING_SHARE };
