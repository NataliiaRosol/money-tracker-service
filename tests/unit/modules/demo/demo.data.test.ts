import { describe, expect, it } from 'vitest';
import { getDefaultCategories } from '../../../../src/modules/categories/category.defaults.js';
import { buildDemoTransactions } from '../../../../src/modules/demo/demo.data.js';

describe('buildDemoTransactions', () => {
  it('covers the last six months across a new year, without future dates', () => {
    const today = new Date('2027-02-10T02:00:00Z');
    const dates = buildDemoTransactions(today).map((t) => t.date);

    expect(dates.every((d) => d <= today)).toBe(true);
    const months = new Set(dates.map((d) => d.toISOString().slice(0, 7)));
    expect([...months].sort()).toEqual([
      '2026-09',
      '2026-10',
      '2026-11',
      '2026-12',
      '2027-01',
      '2027-02',
    ]);
  });

  it('uses only default categories', () => {
    const known = new Set(getDefaultCategories('en').map((c) => `${c.type}:${c.name}`));
    const used = buildDemoTransactions(new Date('2026-12-28')).map(
      (t) => `${t.type}:${t.category}`,
    );
    expect(used.filter((c) => !known.has(c))).toEqual([]);
  });
});
