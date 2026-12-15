import { formatKRW, parseAmountInput } from './money'

test('formatKRW', () => {
  expect(formatKRW(1234567)).toBe('1,234,567원')
  expect(formatKRW(0)).toBe('0원')
})

test('parseAmountInput accepts positive integers with commas and 원', () => {
  expect(parseAmountInput('12,000')).toBe(12000)
  expect(parseAmountInput(' 12000원 ')).toBe(12000)
})

test('parseAmountInput rejects invalid input', () => {
  for (const bad of ['', '0', '-500', '12.5', 'abc', '1e3', '   ', '원']) expect(parseAmountInput(bad)).toBeNull()
})
