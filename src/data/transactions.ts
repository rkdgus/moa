import { useQuery } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import { monthRange, type YearMonth } from '../lib/month'
import type { Transaction, TxType } from '../lib/types'
import { useHousehold } from '../app/HouseholdContext'

const COLS = 'id, household_id, occurred_at, amount, type, category_id, memo, merchant, author_id, source, status, created_at, updated_at'

export async function listTransactionsBetween(householdId: string, fromYm: YearMonth, toYm: YearMonth): Promise<Transaction[]> {
  const { data, error } = await supabase
    .from('transactions')
    .select(COLS)
    .eq('household_id', householdId)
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
      source: 'manual',
      status: 'confirmed',
    })
    .select(COLS)
    .single()
  if (error) throw new Error(error.message)
  return data as Transaction
}

export type TransactionPatch = Partial<Pick<Transaction, 'type' | 'amount' | 'category_id' | 'memo' | 'occurred_at' | 'status'>>

export async function updateTransaction(id: string, patch: TransactionPatch): Promise<void> {
  const { error } = await supabase.from('transactions').update(patch).eq('id', id)
  if (error) throw new Error(error.message)
}

export async function deleteTransaction(id: string): Promise<void> {
  const { error } = await supabase.from('transactions').delete().eq('id', id)
  if (error) throw new Error(error.message)
}
