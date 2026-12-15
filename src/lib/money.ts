export function formatKRW(amount: number): string {
  return `${amount.toLocaleString('ko-KR')}원`
}

/** 양의 정수 금액만 허용. 쉼표와 '원'은 무시한다. */
export function parseAmountInput(input: string): number | null {
  const cleaned = input.trim().replace(/,/g, '').replace(/원$/, '').trim()
  if (!/^\d+$/.test(cleaned)) return null
  const n = Number(cleaned)
  return Number.isSafeInteger(n) && n > 0 ? n : null
}
