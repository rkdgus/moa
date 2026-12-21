import { categoryCompare, monthCompare } from './compare'
import { cat, tx } from '../test-utils'

// 2026-12-21 15:00 KST
const now = new Date('2026-12-21T06:00:00Z')
const at = (ymd: string) => `${ymd}T03:00:00Z` // 같은 날 정오 KST

test('this month so far vs last month up to the same day', () => {
  const cur = [tx({ amount: 100000, occurred_at: at('2026-12-05') }), tx({ amount: 50000, occurred_at: at('2026-12-21') })]
  const prev = [
    tx({ amount: 120000, occurred_at: at('2026-11-10') }),
    tx({ amount: 80000, occurred_at: at('2026-11-21') }),
    tx({ amount: 999999, occurred_at: at('2026-11-22') }), // 오늘(21일) 이후는 빼고 비교
    tx({ amount: 5000, type: 'income', occurred_at: at('2026-11-02') }),
    tx({ amount: 7000, occurred_at: at('2026-11-03'), cancelled_at: '2026-11-04T00:00:00Z' }),
  ]
  expect(monthCompare(cur, prev, '2026-12', now)).toEqual({ current: 150000, previous: 200000, diff: -50000, toDate: true })
})

test('a past month compares whole months', () => {
  const cur = [tx({ amount: 30000, occurred_at: at('2026-11-30') })]
  const prev = [tx({ amount: 10000, occurred_at: at('2026-10-31') })]
  expect(monthCompare(cur, prev, '2026-11', now)).toEqual({ current: 30000, previous: 10000, diff: 20000, toDate: false })
})

test('no comparison for future months or when last month had nothing', () => {
  expect(monthCompare([], [tx({ amount: 1, occurred_at: at('2026-12-01') })], '2027-01', now)).toBeNull()
  expect(monthCompare([tx({ amount: 1000, occurred_at: at('2026-12-01') })], [], '2026-12', now)).toBeNull()
})

test('category changes, biggest change first', () => {
  const cats = [cat('food', '식비'), cat('cafe', '카페'), cat('mart', '장보기')]
  const cur = [
    tx({ amount: 90000, category_id: 'food', occurred_at: at('2026-12-02') }),
    tx({ amount: 10000, category_id: 'cafe', occurred_at: at('2026-12-02') }),
  ]
  const prev = [
    tx({ amount: 40000, category_id: 'food', occurred_at: at('2026-11-02') }),
    tx({ amount: 12000, category_id: 'cafe', occurred_at: at('2026-11-02') }),
    tx({ amount: 30000, category_id: 'mart', occurred_at: at('2026-11-02') }),
    tx({ amount: 70000, category_id: 'mart', occurred_at: at('2026-11-25') }), // 같은 날짜까지만
  ]
  expect(categoryCompare(cur, prev, cats, '2026-12', now)).toEqual([
    { categoryId: 'food', name: '식비', current: 90000, previous: 40000, diff: 50000 },
    { categoryId: 'mart', name: '장보기', current: 0, previous: 30000, diff: -30000 },
    { categoryId: 'cafe', name: '카페', current: 10000, previous: 12000, diff: -2000 },
  ])
})

test('rows from other months are never counted', () => {
  const cur = [tx({ amount: 100, occurred_at: at('2026-12-02') }), tx({ amount: 7, occurred_at: at('2026-11-02') })]
  const prev = [tx({ amount: 50, occurred_at: at('2026-11-02') }), tx({ amount: 9, occurred_at: at('2026-12-02') })]
  expect(monthCompare(cur, prev, '2026-12', now)).toMatchObject({ current: 100, previous: 50 })
})
