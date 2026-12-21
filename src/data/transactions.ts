import { useQuery } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import { monthRange, type YearMonth } from '../lib/month'
import type { PaymentMethod, Transaction, TxType } from '../lib/types'
import { useHousehold } from '../app/HouseholdContext'
import { normalizeMerchant } from '../notifications/merchant'

const COLS = 'id, household_id, occurred_at, amount, type, category_id, memo, merchant, author_id, source, status, created_at, updated_at, card_id, card_issuer, card_last4, installment_plan_id, installment_seq, original_currency, original_amount, payment_method, bank'

export async function listTransactionsBetween(householdId: string, fromYm: YearMonth, toYm: YearMonth): Promise<Transaction[]> {
  const { data, error } = await supabase
    .from('transactions')
    .select(COLS)
    .eq('household_id', householdId)
    .is('cancelled_at', null)
    .gte('occurred_at', monthRange(fromYm).start)
    .lt('occurred_at', monthRange(toYm).end)
    .order('occurred_at', { ascending: false })
  if (error) throw new Error(error.message)
  return (data ?? []) as Transaction[]
}

export function listTransactions(householdId: string, ym: YearMonth): Promise<Transaction[]> {
  return listTransactionsBetween(householdId, ym, ym)
}

export function useTransactions(ym: YearMonth) {
  const { householdId } = useHousehold()
  return useQuery({ queryKey: ['tx', householdId, ym], queryFn: () => listTransactions(householdId, ym) })
}

export function useTransactionsBetween(fromYm: YearMonth, toYm: YearMonth) {
  const { householdId } = useHousehold()
  return useQuery({
    queryKey: ['tx', householdId, fromYm, toYm],
    queryFn: () => listTransactionsBetween(householdId, fromYm, toYm),
  })
}

export interface NewTransaction {
  householdId: string
  type: TxType
  amount: number
  categoryId: string | null
  memo?: string
  occurredAt: string
  /** 지출일 때 현금/카드. 카드면 cardId·cardIssuer 함께 */
  paymentMethod?: PaymentMethod | null
  cardId?: string | null
  cardIssuer?: string | null
}

export async function addTransaction(input: NewTransaction): Promise<Transaction> {
  const { data: u } = await supabase.auth.getUser()
  const { data, error } = await supabase
    .from('transactions')
    .insert({
      household_id: input.householdId,
      type: input.type,
      amount: input.amount,
      category_id: input.categoryId,
      memo: input.memo || null,
      occurred_at: input.occurredAt,
      author_id: u.user?.id,
      payment_method: input.paymentMethod ?? null,
      card_id: input.cardId ?? null,
      card_issuer: input.cardIssuer ?? null,
      source: 'manual',
      status: 'confirmed',
    })
    .select(COLS)
    .single()
  if (error) throw new Error(error.message)
  return data as Transaction
}

export type TransactionPatch = Partial<Pick<Transaction, 'type' | 'amount' | 'category_id' | 'memo' | 'occurred_at' | 'status' | 'payment_method' | 'card_id' | 'card_issuer'>>

export async function updateTransaction(id: string, patch: TransactionPatch): Promise<void> {
  const { error } = await supabase.from('transactions').update(patch).eq('id', id)
  if (error) throw new Error(error.message)
}

export async function deleteTransaction(id: string): Promise<void> {
  const { error } = await supabase.from('transactions').delete().eq('id', id)
  if (error) throw new Error(error.message)
}

export type ConfirmPatch = Pick<Transaction, 'type' | 'amount' | 'category_id' | 'memo' | 'occurred_at'> & Partial<Pick<Transaction, 'payment_method' | 'card_id' | 'card_issuer'>>

/**
 * 내역 저장·확정. 가맹점이 있으면 가맹점→카테고리 규칙을 배우고,
 * 할부 회차면 같은 할부의 모든 회차에 카테고리를 적용한다.
 */
export async function confirmTransaction(t: Transaction, patch: ConfirmPatch): Promise<void> {
  const { error } = await supabase.from('transactions').update({ ...patch, status: 'confirmed' }).eq('id', t.id)
  if (error) throw new Error(error.message)
  if (t.merchant && patch.category_id && patch.type === 'expense') {
    const { error: e2 } = await supabase.from('merchant_rules').upsert(
      { household_id: t.household_id, merchant_key: normalizeMerchant(t.merchant), category_id: patch.category_id, updated_at: new Date().toISOString() },
      { onConflict: 'household_id,merchant_key' },
    )
    if (e2) throw new Error(e2.message)
  }
  if (t.installment_plan_id && patch.category_id) {
    const { error: e3 } = await supabase.from('transactions').update({ category_id: patch.category_id }).eq('installment_plan_id', t.installment_plan_id)
    if (e3) throw new Error(e3.message)
  }
}
