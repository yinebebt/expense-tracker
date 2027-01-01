import { Transaction } from '../models/transaction.model';
import {
  countedIn,
  dayRange,
  flowTotals,
  monthRange,
  monthSummary,
  weekRange,
  weekSummary,
} from './summary';

let n = 0;
const tx = (at: Date, amountMinor: number, p: Partial<Transaction> = {}): Transaction => ({
  id: `t${++n}`,
  amountMinor,
  currency: 'ETB',
  type: 'debit',
  occurredAt: at.getTime(),
  merchant: null,
  reference: null,
  source: 'CBE',
  account: null,
  counterAccount: null,
  smsId: null,
  dedupKey: `k${n}`,
  category: 'other',
  categoryManual: false,
  needsReview: false,
  rawText: null,
  balanceMinor: null,
  createdAt: 0,
  ...p,
});

// Thursday 22 October 2026, 14:00 local time.
const NOW = new Date(2026, 9, 22, 14, 0);

describe('date ranges', () => {
  it('day is local midnight to midnight', () => {
    const r = dayRange(NOW);
    expect(r.start).toEqual(new Date(2026, 9, 22));
    expect(r.end).toEqual(new Date(2026, 9, 23));
  });

  it('week runs Monday to Sunday', () => {
    const r = weekRange(NOW);
    expect(r.start).toEqual(new Date(2026, 9, 19));
    expect(r.end).toEqual(new Date(2026, 9, 26));
  });

  it('week of a Sunday belongs to the preceding Monday', () => {
    expect(weekRange(new Date(2026, 9, 25, 23, 59)).start).toEqual(new Date(2026, 9, 19));
    expect(weekRange(new Date(2026, 9, 26, 0, 0)).start).toEqual(new Date(2026, 9, 26));
  });

  it('week can span a month boundary', () => {
    const r = weekRange(new Date(2026, 10, 1)); // Sunday 1 November
    expect(r.start).toEqual(new Date(2026, 9, 26));
    expect(r.end).toEqual(new Date(2026, 10, 2));
  });

  it('month is the calendar month', () => {
    const r = monthRange(NOW);
    expect(r.start).toEqual(new Date(2026, 9, 1));
    expect(r.end).toEqual(new Date(2026, 10, 1));
  });
});

describe('monthSummary and weekSummary', () => {
  const txs = [
    tx(new Date(2026, 9, 22, 8, 0), 15000, { category: 'food' }), // today
    tx(new Date(2026, 9, 22, 0, 0), 5000, { category: 'transport' }), // today, at midnight
    tx(new Date(2026, 9, 21, 23, 59), 10000, { category: 'food' }), // yesterday, this week
    tx(new Date(2026, 9, 19, 0, 0), 20000, { category: 'bills' }), // Monday, this week
    tx(new Date(2026, 9, 18, 23, 59), 99900, { category: 'shopping' }), // Sunday, last week, this month
    tx(new Date(2026, 8, 30, 12, 0), 77700, { category: 'shopping' }), // last month
    tx(new Date(2026, 9, 20, 9, 0), 500000, { type: 'credit', category: 'income' }), // income this week
    tx(new Date(2026, 9, 20, 9, 0), 200000, { category: 'transfers' }), // own-account transfer out
    tx(new Date(2026, 9, 20, 9, 1), 200000, { type: 'credit', category: 'transfers' }), // and in
    tx(new Date(2026, 9, 22, 9, 0), 4500, { type: 'unknown', category: null, needsReview: true }),
  ];
  const month = monthSummary(txs, NOW);
  const week = weekSummary(txs, NOW);

  it('totals the week and the month from debits only', () => {
    expect(week.spent).toBe(50000);
    expect(month.spent).toBe(149900);
  });

  it('counts credits as received, not spent', () => {
    expect(month.received).toBe(500000);
  });

  it('excludes own-account transfers and unknown rows', () => {
    expect(week.spent).toBe(50000);
    expect(month.byCategory.find((c) => c.category === 'transfers')).toBeUndefined();
  });

  it('ranks categories by this month’s spending', () => {
    expect(month.byCategory[0]).toEqual({ category: 'shopping', amountMinor: 99900 });
    expect(month.byCategory.map((c) => c.category)).toEqual([
      'shopping',
      'food',
      'bills',
      'transport',
    ]);
  });

  it('splits the week into seven days of spending, Monday first', () => {
    expect(week.days.map((d) => d.day.getDate())).toEqual([19, 20, 21, 22, 23, 24, 25]);
    expect(week.days.map((d) => d.spentMinor)).toEqual([20000, 0, 10000, 20000, 0, 0, 0]);
  });

  it('summarizes an earlier week from any day in it', () => {
    const last = weekSummary(txs, new Date(2026, 9, 15));
    expect(last.start).toEqual(new Date(2026, 9, 12));
    expect(last.days.map((d) => d.spentMinor)).toEqual([0, 0, 0, 0, 0, 0, 99900]);
  });

  it('summarizes an earlier month from any day in it', () => {
    const last = monthSummary(txs, new Date(2026, 8, 3));
    expect(last.start).toEqual(new Date(2026, 8, 1));
    expect(last.spent).toBe(77700);
    expect(last.byCategory).toEqual([{ category: 'shopping', amountMinor: 77700 }]);
  });

  it('lists the debits behind a day’s total', () => {
    const today = countedIn(txs, 'debit', dayRange(NOW));
    expect(today.map((t) => t.amountMinor)).toEqual([15000, 5000]);
    expect(today.reduce((sum, t) => sum + t.amountMinor!, 0)).toBe(week.days[3].spentMinor);
  });

  it('lists a day’s income without transfers', () => {
    const tuesday = dayRange(new Date(2026, 9, 20)); // only income and transfers
    expect(countedIn(txs, 'debit', tuesday)).toEqual([]);
    expect(countedIn(txs, 'credit', tuesday).map((t) => t.amountMinor)).toEqual([500000]);
  });

  it('keeps money out and in apart, skipping transfers and unknown rows', () => {
    expect(flowTotals(txs)).toEqual({ spent: 227600, received: 500000 });
    expect(flowTotals([])).toEqual({ spent: 0, received: 0 });
  });

  it('reports money moved between own accounts once per move', () => {
    expect(month.moved).toEqual({ amountMinor: 200000, count: 1 });
  });

  it('handles no transactions', () => {
    const empty = monthSummary([], NOW);
    expect(empty.spent).toBe(0);
    expect(empty.byCategory).toEqual([]);
    expect(weekSummary([], NOW).days).toHaveLength(7);
    expect(empty.moved).toEqual({ amountMinor: 0, count: 0 });
  });
});
