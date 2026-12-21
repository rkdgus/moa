import { dueMonths, nextDue, startYmFor, dueAt } from './recurring'

// 2026-12-21 15:00 KST
const now = new Date('2026-12-21T06:00:00Z')
const rule = (p: Partial<{ day_of_month: number; start_ym: string; active: boolean }>) => ({ day_of_month: 25, start_ym: '2026-12', active: true, ...p })

test('a month is due once its day has come (KST)', () => {
  expect(dueMonths(rule({ day_of_month: 25 }), now)).toEqual([])
  expect(dueMonths(rule({ day_of_month: 21 }), now)).toEqual(['2026-12'])
  expect(dueMonths(rule({ day_of_month: 5, start_ym: '2026-10' }), now)).toEqual(['2026-10', '2026-11', '2026-12'])
})

test('day 31 falls on the last day of shorter months', () => {
  expect(dueAt('2027-02', 31)).toBe('2027-02-28T00:00:00.000Z')
  expect(dueAt('2026-12', 31)).toBe('2026-12-31T00:00:00.000Z')
})

test('paused rules and far-back start months are limited', () => {
  expect(dueMonths(rule({ active: false, day_of_month: 1 }), now)).toEqual([])
  expect(dueMonths(rule({ day_of_month: 1, start_ym: '2020-01' }), now)).toHaveLength(12)
})

test('a new fixed expense starts this month only if its day has not passed', () => {
  expect(startYmFor(25, now)).toBe('2026-12')
  expect(startYmFor(21, now)).toBe('2026-12')
  expect(startYmFor(20, now)).toBe('2027-01')
})

test('next date to show', () => {
  expect(nextDue(rule({ day_of_month: 25 }), now)).toBe('2026-12-25T00:00:00.000Z')
  expect(nextDue(rule({ day_of_month: 10 }), now)).toBe('2027-01-10T00:00:00.000Z')
  expect(nextDue(rule({ day_of_month: 10, start_ym: '2027-03' }), now)).toBe('2027-03-10T00:00:00.000Z')
})
