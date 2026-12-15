import { useSearchParams } from 'react-router-dom'
import { currentYearMonth, type YearMonth } from '../lib/month'

/** URL의 ?ym=2026-12 를 월 상태로 사용 */
export function useMonthParam(): [YearMonth, (ym: YearMonth) => void] {
  const [params, setParams] = useSearchParams()
  const raw = params.get('ym')
  const ym = raw && /^\d{4}-(0[1-9]|1[0-2])$/.test(raw) ? raw : currentYearMonth()
  return [
    ym,
    (next) =>
      setParams((p) => {
        p.set('ym', next)
        return p
      }, { replace: true }),
  ]
}
