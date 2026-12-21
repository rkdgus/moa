import { currentYearMonth, shiftMonth, toKstDate, type YearMonth } from './month'

export interface RecurringSchedule { day_of_month: number; start_ym: YearMonth; active: boolean }

/** 한 번에 따라잡는 최대 개월 수 (오래 앱을 안 열었을 때) */
const MAX_CATCH_UP = 12

/** 그 달 기록 시각: 정한 날(그 달에 없으면 말일) 오전 9시 KST */
export function dueAt(ym: YearMonth, day: number): string {
  const [y, m] = ym.split('-').map(Number)
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate()
  return new Date(Date.UTC(y, m - 1, Math.min(day, last))).toISOString()
}

/** 기록해야 할 달들: 시작 달부터 이번 달까지, 정한 날이 지난 달만 (오래된 달부터, 최대 12개월) */
export function dueMonths(rule: RecurringSchedule, now: Date = new Date()): YearMonth[] {
  if (!rule.active) return []
  const today = toKstDate(now.toISOString())
  const out: YearMonth[] = []
  for (let ym = currentYearMonth(now); ym >= rule.start_ym && out.length < MAX_CATCH_UP; ym = shiftMonth(ym, -1)) {
    if (toKstDate(dueAt(ym, rule.day_of_month)) <= today) out.unshift(ym)
  }
  return out
}

/** 새 고정지출의 시작 달: 이번 달 날짜가 아직 안 지났으면 이번 달, 지났으면 다음 달 (이미 낸 돈을 또 기록하지 않게) */
export function startYmFor(day: number, now: Date = new Date()): YearMonth {
  const ym = currentYearMonth(now)
  return toKstDate(dueAt(ym, day)) >= toKstDate(now.toISOString()) ? ym : shiftMonth(ym, 1)
}

/** 다음에 기록될 날 (화면 표시용) */
export function nextDue(rule: RecurringSchedule, now: Date = new Date()): string {
  const today = toKstDate(now.toISOString())
  let ym = rule.start_ym > currentYearMonth(now) ? rule.start_ym : currentYearMonth(now)
  if (toKstDate(dueAt(ym, rule.day_of_month)) < today) ym = shiftMonth(ym, 1)
  return dueAt(ym, rule.day_of_month)
}
