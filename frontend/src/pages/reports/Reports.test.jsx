import { describe, expect, it } from 'vitest';
import { buildReport } from './Reports';

const future = (months) => {
  const date = new Date();
  date.setDate(1);
  date.setMonth(date.getMonth() + months);
  return date.toISOString();
};

const row = (market, extra = {}) => ({ market, totalVolume: 0, numUsers: 0, lastProbability: 0.5, ...extra });

describe('buildReport', () => {
  it('splits lifecycle, ranks topics and fills empty months', () => {
    const report = buildReport([
      row({ id: 1, resolutionDateTime: future(1), tags: [{ slug: 'art', displayName: 'Art' }] }, { totalVolume: 30, numUsers: 3, lastProbability: 0.95 }),
      row({ id: 2, resolutionDateTime: future(3) }, { totalVolume: 50, numUsers: 1, lastProbability: 0.05 }),
      row({ id: 3, resolutionDateTime: '2020-01-01T00:00:00Z' }, { totalVolume: 5 }),
      row({ id: 4, resolutionDateTime: '2020-01-01T00:00:00Z', isResolved: true }),
    ]);

    expect(report.lifecycle).toEqual({ open: 2, closed: 1, resolved: 1 });
    expect(report.totalVolume).toBe(85);
    expect(report.avgTraders).toBe(1);
    expect(report.topics.map((topic) => [topic.label, topic.volume])).toEqual([['Untagged', 55], ['Art', 30]]);
    expect(report.confidence[9].markets).toBe(1);
    expect(report.confidence[0].markets).toBe(1);
    expect(report.closing).toHaveLength(13);
    expect(report.closing.slice(0, 4).map((month) => month.markets)).toEqual([0, 1, 0, 1]);
    expect(report.closing[12]).toEqual({ month: 'Later', markets: 0 });
    expect(report.topMarkets[0].id).toBe(2);
  });
});
