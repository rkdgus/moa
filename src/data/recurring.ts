import { useQuery } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import type { Card, PaymentMethod } from '../lib/types'
import { useHousehold } from '../app/HouseholdContext'
import { dueAt, dueMonths } from '../lib/recurring'

export interface RecurringRule {
  id: string
  household_id: string
  name: string
  amount: number
  category_id: string | null
  day_of_month: number
  payment_method: PaymentMethod | null
  card_id: string | null
  needs_confirm: boolean
  start_ym: string
  active: boolean
}

/** 같은 돈으로 보는 범위: 정한 날 앞뒤 3일 안에 같은 금액의 카드·은행 알림 내역이 있으면 이미 기록된 것 */
export const PAID_WINDOW_MS = 3 * 24 * 3600 * 1000

const COLS = 'id, household_id, name, amount, category_id, day_of_month, payment_method, card_id, needs_confirm, start_ym, active'

export function useRecurring() {
  const { householdId } = useHousehold()
  return useQuery({
    queryKey: ['recurring', householdId],
    queryFn: async () => {
      const { data, error } = await supabase.from('recurring_expenses').select(COLS).eq('household_id', householdId).order('day_of_month')
      if (error) throw new Error(error.message)
      return (data ?? []).map((r) => ({ ...r, amount: Number(r.amount) })) as RecurringRule[]
    },
  })
}

export async function createRecurring(input: Omit<RecurringRule, 'id' | 'active'>): Promise<void> {
  const { error } = await supabase.from('recurring_expenses').insert(input)
  if (error) throw new Error(error.message)
}

export async function setRecurringActive(id: string, active: boolean): Promise<void> {
  const { error } = await supabase.from('recurring_expenses').update({ active }).eq('id', id)
  if (error) throw new Error(error.message)
}

export async function deleteRecurring(id: string): Promise<void> {
  const { error } = await supabase.from('recurring_expenses').delete().eq('id', id)
  if (error) throw new Error(error.message)
}

export interface RecurringDeps {
  rules(householdId: string): Promise<RecurringRule[]>
  /** 이미 기록된 "고정지출id|월" */
  recorded(ruleIds: string[]): Promise<Set<string>>
  /** 정한 날 앞뒤로 같은 금액의 카드·은행 알림 내역이 이미 있는지 */
  alreadyPaid(householdId: string, amount: number, dueIso: string): Promise<boolean>
  cards(householdId: string): Promise<Card[]>
  /** 같은 고정지출·같은 달이 이미 있으면 조용히 건너뛴다 (여러 폰이 동시에 열어도 한 번만) */
  insert(rows: Array<Record<string, unknown>>): Promise<void>
}

/** 날이 된 고정지출을 내역으로 만든다. 만든 개수를 돌려준다 */
export async function materializeRecurring(householdId: string, userId: string, deps: RecurringDeps = supabaseRecurringDeps, now: Date = new Date()): Promise<number> {
  const rules = (await deps.rules(householdId)).filter((r) => r.active)
  const due = rules.flatMap((r) => dueMonths(r, now).map((ym) => ({ r, ym })))
  if (due.length === 0) return 0
  const done = await deps.recorded([...new Set(due.map((d) => d.r.id))])
  const cards = await deps.cards(householdId)
  const rows: Array<Record<string, unknown>> = []
  for (const { r, ym } of due) {
    if (done.has(`${r.id}|${ym}`)) continue
    const at = dueAt(ym, r.day_of_month)
    if (await deps.alreadyPaid(householdId, r.amount, at)) continue
    const card = r.card_id ? cards.find((c) => c.id === r.card_id) : undefined
    rows.push({
      household_id: householdId, recurring_id: r.id, recurring_ym: ym, occurred_at: at,
      amount: r.amount, type: 'expense', category_id: r.category_id, memo: null, merchant: r.name,
      author_id: card?.owner_id ?? userId, source: 'recurring', status: r.needs_confirm ? 'pending' : 'confirmed',
      payment_method: r.payment_method, card_id: card?.id ?? null, card_issuer: card?.issuer ?? null,
    })
  }
  if (rows.length) await deps.insert(rows)
  return rows.length
}

function check<T>(r: { data: T; error: { message: string } | null }): T {
  if (r.error) throw new Error(r.error.message)
  return r.data
}

export const supabaseRecurringDeps: RecurringDeps = {
  async rules(householdId) {
    const rows = check(await supabase.from('recurring_expenses').select(COLS).eq('household_id', householdId).eq('active', true)) as RecurringRule[]
    return rows.map((r) => ({ ...r, amount: Number(r.amount) }))
  },
  async recorded(ruleIds) {
    const rows = check(await supabase.from('transactions').select('recurring_id, recurring_ym').in('recurring_id', ruleIds)) as Array<{ recurring_id: string; recurring_ym: string }>
    return new Set(rows.map((r) => `${r.recurring_id}|${r.recurring_ym}`))
  },
  async alreadyPaid(householdId, amount, dueIso) {
    const t = Date.parse(dueIso)
    const rows = check(await supabase.from('transactions').select('id')
      .eq('household_id', householdId).eq('source', 'notification').eq('type', 'expense').eq('amount', amount).is('cancelled_at', null)
      .gte('occurred_at', new Date(t - PAID_WINDOW_MS).toISOString()).lte('occurred_at', new Date(t + PAID_WINDOW_MS).toISOString()).limit(1)) as unknown[]
    return rows.length > 0
  },
  async cards(householdId) {
    return check(await supabase.from('cards').select('id, household_id, owner_id, issuer, last4, nickname').eq('household_id', householdId)) as Card[]
  },
  async insert(rows) {
    check(await supabase.from('transactions').upsert(rows, { onConflict: 'recurring_id,recurring_ym', ignoreDuplicates: true }))
  },
}
