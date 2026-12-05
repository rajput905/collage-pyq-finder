const { buildPlan, scoreTopics } = require('../src/services/planner');

const frequency = {
  totalPapers: 10,
  topics: [
    { topicId: 'a', name: 'A', unit: 1, estimatedHours: 6, questionCount: 10, totalMarks: 80, papersAppeared: 10, appearanceRate: 1 },
    { topicId: 'b', name: 'B', unit: 2, estimatedHours: 4, questionCount: 5, totalMarks: 40, papersAppeared: 5, appearanceRate: 0.5 },
    { topicId: 'c', name: 'C', unit: 3, estimatedHours: 3, questionCount: 1, totalMarks: 5, papersAppeared: 1, appearanceRate: 0.1 },
  ],
};

describe('priority score', () => {
  test('frequent topics score higher', () => {
    const s = scoreTopics(frequency, {});
    const byId = Object.fromEntries(s.map((t) => [t.topicId, t]));
    expect(byId.a.priority).toBe(100);
    expect(byId.a.priority).toBeGreaterThan(byId.b.priority);
    expect(byId.b.priority).toBeGreaterThan(byId.c.priority);
  });

  test('progress lowers priority and remaining hours', () => {
    const s = scoreTopics(frequency, { a: 'in_progress', b: 'done' });
    const byId = Object.fromEntries(s.map((t) => [t.topicId, t]));
    expect(byId.a.priority).toBe(60);
    expect(byId.a.remainingHours).toBe(3);
    expect(byId.b.priority).toBe(0);
    expect(byId.b.remainingHours).toBe(0);
  });
});

describe('greedy weekly plan', () => {
  test('fills weeks from the highest priority down and carries topics over', () => {
    const plan = buildPlan({ frequency, progressByTopic: {}, hoursPerWeek: 5, weeks: 3 });
    expect(plan.weeks[0].items).toEqual([expect.objectContaining({ topicId: 'a', hours: 5, continued: false, finishes: false })]);
    expect(plan.weeks[1].items[0]).toEqual(expect.objectContaining({ topicId: 'a', hours: 1, continued: true, finishes: true }));
    expect(plan.weeks[1].items[1]).toEqual(expect.objectContaining({ topicId: 'b', hours: 4 }));
    expect(plan.weeks[2].items[0]).toEqual(expect.objectContaining({ topicId: 'c', hours: 3 }));
    expect(plan.weeks[2].spareHours).toBe(2);
    expect(plan.weeks[2].revision.topics[0].topicId).toBe('a');
    expect(plan.unscheduled).toEqual([]);
    expect(plan.summary).toEqual(expect.objectContaining({ requiredHours: 13, availableHours: 15, coverage: 100 }));
  });

  test('reports topics that do not fit', () => {
    const plan = buildPlan({ frequency, progressByTopic: {}, hoursPerWeek: 4, weeks: 2 });
    expect(plan.summary.scheduledHours).toBe(8);
    expect(plan.unscheduled.map((u) => u.topicId)).toEqual(['b', 'c']);
    expect(plan.summary.coverage).toBe(62);
  });

  test('done topics are skipped', () => {
    const plan = buildPlan({ frequency, progressByTopic: { a: 'done', b: 'done', c: 'done' }, hoursPerWeek: 10, weeks: 1 });
    expect(plan.weeks[0].items).toEqual([]);
    expect(plan.summary.requiredHours).toBe(0);
    expect(plan.summary.coverage).toBe(100);
  });
});
