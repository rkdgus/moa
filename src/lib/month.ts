export type YearMonth = string // "2026-12"

const KST_OFFSET_MS = 9 * 60 * 60 * 1000 // 한국은 서머타임 없음

const pad = (n: number) => String(n).padStart(2, '0')

function parse(ym: YearMonth): [number, number] {
  const [y, m] = ym.split('-').map(Number)
  return [y, m]
}

export function shiftMonth(ym: YearMonth, delta: number): YearMonth {
  const [y, m] = parse(ym)
  const idx = y * 12 + (m - 1) + delta
  return `${Math.floor(idx / 12)}-${pad((idx % 12) + 1)}`
}

/** KST 기준 월의 시작과 다음 달 시작 (UTC ISO 문자열, [start, end)) */
export function monthRange(ym: YearMonth): { start: string; end: string } {
  const startOf = (v: YearMonth) => {
    const [y, m] = parse(v)
    return new Date(Date.UTC(y, m - 1, 1) - KST_OFFSET_MS).toISOString()
  }
  return { start: startOf(ym), end: startOf(shiftMonth(ym, 1)) }
}

export function toYearMonth(iso: string): YearMonth {
  const d = new Date(new Date(iso).getTime() + KST_OFFSET_MS)
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}`
}

export function currentYearMonth(now: Date = new Date()): YearMonth {
  return toYearMonth(now.toISOString())
}

/** KST 날짜 문자열 "2026-12-31" */
export function toKstDate(iso: string): string {
  const d = new Date(new Date(iso).getTime() + KST_OFFSET_MS)
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`
}

/** 최근 n개월 (오래된 달부터) */
export function lastMonths(ym: YearMonth, n: number): YearMonth[] {
  return Array.from({ length: n }, (_, i) => shiftMonth(ym, i - n + 1))
}
