import { buildCalendar, heatLevel } from './calendar'
import type { Transaction } from './types'

const tx = (at: string, amount: number | null, type: 'expense' | 'income' = 'expense', extra: Partial<Transaction> = {}) =>
  ({ id: at + amount, household_id: 'h', type, amount, occurred_at: at, category_id: null, memo: null, author_id: 'u', status: 'confirmed', ...extra }) as Transaction

// 2026-12-22 15:00 KST
const now = new Date('2026-12-22T06:00:00Z')

test('a month grid starts on Sunday with blanks; days hold KST totals', () => {
  const cal = buildCalendar('2026-12', [
    tx('2026-12-01T15:30:00Z', 5000), // KST 12/2 00:30
    tx('2026-12-02T03:00:00Z', 7000),
    tx('2026-12-02T03:00:00Z', 300000, 'income'),
    tx('2026-12-05T03:00:00Z', null, 'expense', { status: 'pending' }),
    tx('2026-12-06T03:00:00Z', 9000, 'expense', { cancelled_at: '2026-12-06T04:00:00Z' }),
  ], now)
  expect(cal.cells.slice(0, 2)).toEqual([null, null]) // 2026-12-01 is a Tuesday
  const d2 = cal.cells[3]!
  expect(d2).toMatchObject({ day: 2, date: '2026-12-02', spent: 12000, income: 300000, count: 3, future: false })
  expect(cal.cells[6]).toMatchObject({ day: 5, spent: 0, count: 1 })
  expect(cal.cells[7]).toMatchObject({ day: 6, spent: 0 })
  expect(cal.cells.filter(Boolean).at(-1)).toMatchObject({ day: 31, future: true })
  expect(cal.cells.length % 7).toBe(0)
})

test('summary: spent, income, and no-spend days up to today', () => {
  const cal = buildCalendar('2026-12', [tx('2026-12-02T03:00:00Z', 7000), tx('2026-12-03T03:00:00Z', 1000, 'income')], now)
  expect(cal).toMatchObject({ spent: 7000, income: 1000, zeroDays: 21 })
  expect(buildCalendar('2026-11', [], now).zeroDays).toBe(30)
  expect(buildCalendar('2027-01', [], now).zeroDays).toBe(0)
})

test('heat level grows with spending', () => {
  expect([0, 5000, 20000, 50000, 120000].map(heatLevel)).toEqual([0, 1, 2, 3, 4])
})
