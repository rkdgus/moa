import { BANK_NAMES, type Bank } from '../notifications/bank'
import { toYearMonth, type YearMonth } from './month'
import type { Card, Category, Member, Transaction } from './types'
import { ISSUER_NAMES, type Issuer } from '../notifications/parse'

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

/** 카드 이름: 별칭, 없으면 "국민카드 1234" */
export function cardLabel(card: Card): string {
  if (card.nickname) return card.nickname
  const name = ISSUER_NAMES[card.issuer as Issuer] ?? card.issuer
  return card.last4 ? `${name} ${card.last4}` : name
}

/** 거래 하나의 결제수단 구분 키와 이름 */
export function paymentKey(t: Transaction, byId: Map<string, Card>): { key: string; label: string } {
  // 카드 등록 전에 들어온 내역(카드사만 있음)은 그 카드사 카드가 한 장뿐이면 그 카드로 본다
  const only = !t.card_id && t.card_issuer ? [...byId.values()].filter((c) => c.issuer === t.card_issuer) : []
  const card = t.card_id ? byId.get(t.card_id) : only.length === 1 ? only[0] : undefined
  if (card) return { key: `card:${card.id}`, label: cardLabel(card) }
  if (t.card_issuer) return { key: `issuer:${t.card_issuer}`, label: ISSUER_NAMES[t.card_issuer as Issuer] ?? t.card_issuer }
  if (t.payment_method === 'bank' && t.bank) return { key: `bank:${t.bank}`, label: BANK_NAMES[t.bank as Bank] ?? '계좌' }
  if (t.payment_method === 'cash') return { key: 'cash', label: '현금' }
  return { key: 'none', label: '미지정' }
}

/** 목록에 보일 결제수단 이름. 모르면 null */
export function paymentLabel(t: Transaction, cards: Card[]): string | null {
  const r = paymentKey(t, new Map(cards.map((c) => [c.id, c])))
  return r.key === 'none' ? null : r.label
}

/** 결제수단별 지출: 카드 → 카드사 → 현금 → 미지정, 큰 금액 순 */
export function paymentMethodShare(txs: Transaction[], cards: Card[]): Array<{ key: string; label: string; amount: number; ratio: number }> {
  const byId = new Map(cards.map((c) => [c.id, c]))
  const map = new Map<string, { key: string; label: string; amount: number }>()
  let total = 0
  for (const t of txs) {
    if (t.type !== 'expense' || t.amount === null || t.cancelled_at) continue
    const { key, label } = paymentKey(t, byId)
    const row = map.get(key) ?? { key, label, amount: 0 }
    row.amount += t.amount
    map.set(key, row)
    total += t.amount
  }
  return [...map.values()].sort((a, b) => b.amount - a.amount).map((r) => ({ ...r, ratio: total ? r.amount / total : 0 }))
}

export interface CardGoal { cardId: string; label: string; spent: number; goal: number; ratio: number; remaining: number }

/**
 * 실적 목표가 있는 카드마다 이번 달 쓴 돈 (취소 제외, 확인 전 결제 포함).
 * 카드 등록 전에 들어온 내역(카드사만 있음)은 그 카드사 카드가 한 장뿐일 때 그 카드로 센다.
 */
export function cardGoalProgress(txs: Transaction[], cards: Card[]): CardGoal[] {
  const onlyCardOf = (issuer: string) => {
    const same = cards.filter((c) => c.issuer === issuer)
    return same.length === 1 ? same[0].id : null
  }
  const spent = new Map<string, number>()
  for (const t of txs) {
    if (t.type !== 'expense' || t.amount === null || t.cancelled_at) continue
    const id = t.card_id ?? (t.card_issuer ? onlyCardOf(t.card_issuer) : null)
    if (id) spent.set(id, (spent.get(id) ?? 0) + t.amount)
  }
  return cards
    .filter((c) => (c.monthly_goal ?? 0) > 0)
    .map((c) => {
      const goal = c.monthly_goal!
      const s = spent.get(c.id) ?? 0
      return { cardId: c.id, label: cardLabel(c), spent: s, goal, ratio: Math.round((s / goal) * 1000) / 1000, remaining: Math.max(0, goal - s) }
    })
}
