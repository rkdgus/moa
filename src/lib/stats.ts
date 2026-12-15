import { toYearMonth, type YearMonth } from './month'
import type { Category, Member, Transaction } from './types'

export function monthlyTrend(txs: Transaction[], months: YearMonth[]): Array<{ ym: YearMonth; income: number; expense: number }> {
  const map = new Map(months.map((ym) => [ym, { ym, income: 0, expense: 0 }]))
  for (const t of txs) {
    const bucket = map.get(toYearMonth(t.occurred_at))
    if (bucket && t.amount !== null) bucket[t.type] += t.amount
  }
  return months.map((ym) => map.get(ym)!)
}

export function categoryShare(txs: Transaction[], categories: Category[]): Array<{ categoryId: string | null; name: string; amount: number; ratio: number }> {
  const byId = new Map<string | null, number>()
  let total = 0
  for (const t of txs) {
    if (t.type !== 'expense' || t.amount === null) continue
    byId.set(t.category_id, (byId.get(t.category_id) ?? 0) + t.amount)
    total += t.amount
  }
  const names = new Map(categories.map((c) => [c.id, c.name]))
  return [...byId.entries()]
    .map(([categoryId, amount]) => ({
      categoryId,
      name: (categoryId && names.get(categoryId)) || '미분류',
      amount,
      ratio: amount / total,
    }))
    .sort((a, b) => b.amount - a.amount)
}

export function memberSpend(txs: Transaction[], members: Member[]): Array<{ userId: string; name: string; amount: number }> {
  const sums = new Map(members.map((m) => [m.user_id, 0]))
  for (const t of txs) {
    if (t.type === 'expense' && t.amount !== null && t.author_id && sums.has(t.author_id)) sums.set(t.author_id, sums.get(t.author_id)! + t.amount)
  }
  return members
    .map((m) => ({ userId: m.user_id, name: m.display_name, amount: sums.get(m.user_id)! }))
    .sort((a, b) => b.amount - a.amount)
}
