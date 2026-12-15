/** 가맹점 이름 비교용 정규화: (주)·㈜·주식회사, 공백·기호 제거, 소문자 */
export function normalizeMerchant(s: string): string {
  return s
    .replace(/\(주\)|㈜|주식회사/g, '')
    .replace(/[^0-9a-zA-Z가-힣]/g, '')
    .toLowerCase()
}

/** 정규화 후 같거나, 3자 이상이면서 한쪽이 다른 쪽을 포함 */
export function sameMerchant(a: string, b: string): boolean {
  const x = normalizeMerchant(a)
  const y = normalizeMerchant(b)
  if (!x || !y) return false
  if (x === y) return true
  const [short, long] = x.length <= y.length ? [x, y] : [y, x]
  return short.length >= 3 && long.includes(short)
}
