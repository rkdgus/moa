/** 외화 1단위의 원화 환율. 그날 환율(유럽중앙은행 기준) → 없으면 최신 환율 → 그래도 없으면 null */
type FetchFn = (url: string) => Promise<{ ok: boolean; json(): Promise<unknown> }>

const cache = new Map<string, number>()

function krwFrom(j: unknown): number | null {
  const v = (j as { rates?: Record<string, unknown> })?.rates?.KRW
  return typeof v === 'number' && v > 0 ? v : null
}

export async function fetchKrwRate(currency: string, ymd: string, fetchFn: FetchFn = (u) => fetch(u)): Promise<number | null> {
  const cur = currency.toUpperCase()
  if (cur === 'KRW') return 1
  if (!/^[A-Z]{3}$/.test(cur) || !/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return null
  const key = `${cur}|${ymd}`
  const hit = cache.get(key)
  if (hit) return hit
  const urls = [
    `https://api.frankfurter.dev/v1/${ymd}?base=${cur}&symbols=KRW`,
    `https://open.er-api.com/v6/latest/${cur}`,
  ]
  for (const url of urls) {
    try {
      const res = await fetchFn(url)
      if (!res.ok) continue
      const rate = krwFrom(await res.json())
      if (rate) { cache.set(key, rate); return rate }
    } catch {
      // 다음 출처로
    }
  }
  return null
}

/** "USD 12.99 · 환율 1,450.25원 적용" */
export function fxMemo(currency: string, original: number, rate: number): string {
  return `${currency} ${original} · 환율 ${rate.toLocaleString('ko-KR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}원 적용`
}
