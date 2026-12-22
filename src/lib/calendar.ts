import { toKstDate, type YearMonth } from './month'
import type { Transaction } from './types'

export interface CalendarDay {
  day: number
  date: string // "2026-12-02" (KST)
  spent: number
  income: number
  count: number
  future: boolean
}

export interface MonthCalendar {
  /** 일요일부터 7칸씩. 앞뒤 빈칸은 null */
  cells: Array<CalendarDay | null>
  spent: number
  income: number
  /** 오늘까지 지출이 없던 날 수 */
  zeroDays: number
}

const pad = (n: number) => String(n).padStart(2, '0')

/** 하루 지출 → 색 진하기 0~4 */
export function heatLevel(spent: number): number {
  return spent <= 0 ? 0 : spent < 10000 ? 1 : spent < 30000 ? 2 : spent < 70000 ? 3 : 4
}

/** 취소되지 않은, 금액이 있는 내역만 합친다 */
export function buildCalendar(ym: YearMonth, txs: Transaction[], now: Date = new Date()): MonthCalendar {
  const [y, m] = ym.split('-').map(Number)
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate()
  const firstDow = new Date(Date.UTC(y, m - 1, 1)).getUTCDay()
  const today = toKstDate(now.toISOString())
  const byDate = new Map<string, CalendarDay>()
  const cells: Array<CalendarDay | null> = Array(firstDow).fill(null)
  for (let d = 1; d <= days; d++) {
    const date = `${ym}-${pad(d)}`
    const cell = { day: d, date, spent: 0, income: 0, count: 0, future: date > today }
    byDate.set(date, cell)
    cells.push(cell)
  }
  while (cells.length % 7) cells.push(null)
  for (const t of txs) {
    const cell = byDate.get(toKstDate(t.occurred_at))
    if (!cell) continue
    cell.count++
    if (t.amount === null || t.cancelled_at) continue
    if (t.type === 'expense') cell.spent += t.amount
    else cell.income += t.amount
  }
  const all = [...byDate.values()]
  return {
    cells,
    spent: all.reduce((s, c) => s + c.spent, 0),
    income: all.reduce((s, c) => s + c.income, 0),
    zeroDays: all.filter((c) => !c.future && c.spent === 0).length,
  }
}
