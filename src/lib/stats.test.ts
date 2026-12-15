import { monthlyTrend, categoryShare, memberSpend } from './stats'
import { cat, tx } from '../test-utils'

test('monthlyTrend buckets by KST month and fills empty months', () => {
  const txs = [
    tx({ occurred_at: '2026-12-31T14:30:00Z', amount: 1000 }), // 12/31 23:30 KST
    tx({ occurred_at: '2026-12-31T15:30:00Z', amount: 2000 }), // 1/1 00:30 KST
    tx({ occurred_at: '2026-10-05T00:00:00Z', amount: 500000, type: 'income' }),
  ]
  expect(monthlyTrend(txs, ['2026-10', '2026-11', '2026-12', '2027-01'])).toEqual([
    { ym: '2026-10', income: 500000, expense: 0 },
    { ym: '2026-11', income: 0, expense: 0 },
    { ym: '2026-12', income: 0, expense: 1000 },
    { ym: '2027-01', income: 0, expense: 2000 },
  ])
})

test('categoryShare sorts desc, labels null as 미분류, ratios sum to 1', () => {
  const cats = [cat('food', '식비'), cat('cafe', '카페')]
  const txs = [
    tx({ category_id: 'cafe', amount: 1000 }),
    tx({ category_id: 'food', amount: 6000 }),
    tx({ category_id: null, amount: 3000 }),
    tx({ category_id: 'food', amount: 99999, type: 'income' }),
  ]
  const r = categoryShare(txs, cats)
  expect(r.map((x) => [x.name, x.amount])).toEqual([['식비', 6000], ['미분류', 3000], ['카페', 1000]])
  expect(r.reduce((s, x) => s + x.ratio, 0)).toBeCloseTo(1)
  expect(categoryShare([], cats)).toEqual([])
})

test('memberSpend counts expenses only', () => {
  const members = [
    { household_id: 'h1', user_id: 'a', role: 'owner' as const, display_name: '엄마' },
    { household_id: 'h1', user_id: 'b', role: 'member' as const, display_name: '아빠' },
  ]
  const txs = [
    tx({ author_id: 'a', amount: 100 }),
    tx({ author_id: 'b', amount: 300 }),
    tx({ author_id: 'b', amount: 5000, type: 'income' }),
  ]
  expect(memberSpend(txs, members)).toEqual([
    { userId: 'b', name: '아빠', amount: 300 },
    { userId: 'a', name: '엄마', amount: 100 },
  ])
})

test('null amounts are skipped everywhere in stats', () => {
  const txs = [tx({ amount: 1000, category_id: 'food' }), tx({ amount: null, status: 'pending', category_id: 'food' })]
  expect(monthlyTrend(txs, ['2026-12'])).toEqual([{ ym: '2026-12', income: 0, expense: 1000 }])
  expect(categoryShare(txs, [cat('food', '식비')])).toEqual([{ categoryId: 'food', name: '식비', amount: 1000, ratio: 1 }])
  const members = [{ household_id: 'h1', user_id: 'u-mom', role: 'owner' as const, display_name: '엄마' }]
  expect(memberSpend(txs, members)).toEqual([{ userId: 'u-mom', name: '엄마', amount: 1000 }])
})
