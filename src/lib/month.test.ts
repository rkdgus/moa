import { monthRange, toYearMonth, shiftMonth, currentYearMonth } from './month'

test('monthRange is KST month as UTC ISO [start, end)', () => {
  expect(monthRange('2026-12')).toEqual({ start: '2026-11-30T15:00:00.000Z', end: '2026-12-31T15:00:00.000Z' })
})

test('toYearMonth uses KST', () => {
  expect(toYearMonth('2026-12-31T14:30:00Z')).toBe('2026-12')
  expect(toYearMonth('2026-12-31T15:30:00Z')).toBe('2027-01')
})

test('shiftMonth crosses years', () => {
  expect(shiftMonth('2026-01', -1)).toBe('2025-12')
  expect(shiftMonth('2026-12', 1)).toBe('2027-01')
  expect(shiftMonth('2026-06', -18)).toBe('2024-12')
})

test('currentYearMonth uses KST', () => {
  expect(currentYearMonth(new Date('2026-12-31T15:30:00Z'))).toBe('2027-01')
})
