import type { Category, Transaction } from './types'
import { currentYearMonth, shiftMonth, toKstDate, toYearMonth, type YearMonth } from './month'

/**
 * 비교 범위: 이번 달은 오늘 날짜까지(지난달도 같은 날짜까지), 지난 달은 한 달 전체.
 * 앞으로 올 달은 비교하지 않는다 (null)
 */
function windowFor(ym: YearMonth, now: Date): { day: number | null; ym: YearMonth; prevYm: YearMonth } | null {
  const cur = currentYearMonth(now)
  if (ym > cur) return null
  return { day: ym === cur ? Number(toKstDate(now.toISOString()).slice(8, 10)) : null, ym, prevYm: shiftMonth(ym, -1) }
}

/** 비교에 넣을 지출: 금액이 있고 취소되지 않았으며 범위 안 날짜 */
function spendable(t: Transaction, day: number | null, month: YearMonth): t is Transaction & { amount: number } {
  if (t.type !== 'expense' || t.amount === null || t.cancelled_at || toYearMonth(t.occurred_at) !== month) return false
  return day === null || Number(toKstDate(t.occurred_at).slice(8, 10)) <= day
}

export interface MonthCompare { current: number; previous: number; diff: number; toDate: boolean }

/** 이번 달 지출과 지난달(같은 기간) 지출 비교. 지난달 지출이 없으면 null */
export function monthCompare(cur: Transaction[], prev: Transaction[], ym: YearMonth, now: Date = new Date()): MonthCompare | null {
  const w = windowFor(ym, now)
  if (!w) return null
  const total = (list: Transaction[], month: YearMonth) => list.reduce((s, t) => (spendable(t, w.day, month) ? s + t.amount : s), 0)
  const current = total(cur, w.ym)
  const previous = total(prev, w.prevYm)
  if (previous === 0) return null
  return { current, previous, diff: current - previous, toDate: w.day !== null }
}

export interface CategoryChange { categoryId: string | null; name: string; current: number; previous: number; diff: number }

/** 카테고리별 지난달(같은 기간) 대비 증감, 많이 변한 순 */
export function categoryCompare(cur: Transaction[], prev: Transaction[], categories: Category[], ym: YearMonth, now: Date = new Date()): CategoryChange[] {
  const w = windowFor(ym, now)
  if (!w) return []
  const rows = new Map<string | null, { current: number; previous: number }>()
  const add = (list: Transaction[], key: 'current' | 'previous') => {
    const month = key === 'current' ? w.ym : w.prevYm
    for (const t of list) {
      if (!spendable(t, w.day, month)) continue
      const r = rows.get(t.category_id) ?? { current: 0, previous: 0 }
      r[key] += t.amount
      rows.set(t.category_id, r)
    }
  }
  add(cur, 'current')
  add(prev, 'previous')
  const names = new Map(categories.map((c) => [c.id, c.name]))
  return [...rows.entries()]
    .map(([categoryId, r]) => ({ categoryId, name: (categoryId && names.get(categoryId)) || '미분류', ...r, diff: r.current - r.previous }))
    .filter((r) => r.diff !== 0)
    .sort((a, b) => Math.abs(b.diff) - Math.abs(a.diff))
}
