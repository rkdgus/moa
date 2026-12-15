import { normalizeMerchant, sameMerchant } from './merchant'

test('normalizeMerchant strips corp marks, spaces and punctuation', () => {
  expect(normalizeMerchant('(주)스타벅스 코리아')).toBe('스타벅스코리아')
  expect(normalizeMerchant('㈜GS25 역삼점')).toBe('gs25역삼점')
  expect(normalizeMerchant('주식회사 쿠팡')).toBe('쿠팡')
  expect(normalizeMerchant('NETFLIX.COM')).toBe('netflixcom')
})

test('sameMerchant: equal or containment of 3+ chars', () => {
  expect(sameMerchant('스타벅스강남점', '(주)스타벅스강남점')).toBe(true)
  expect(sameMerchant('스타벅스', '스타벅스강남점')).toBe(true)
  expect(sameMerchant('GS', 'GS25역삼점')).toBe(false)
  expect(sameMerchant('이마트', '홈플러스')).toBe(false)
})
