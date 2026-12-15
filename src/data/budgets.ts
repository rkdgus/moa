import { useQuery } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import { shiftMonth, type YearMonth } from '../lib/month'
import type { Budget } from '../lib/types'
import { useHousehold } from '../app/HouseholdContext'

export async function listBudgets(householdId: string, ym: YearMonth): Promise<Budget[]> {
  const { data, error } = await supabase
    .from('budgets')
    .select('id, household_id, year_month, category_id, amount')
    .eq('household_id', householdId)
    .eq('year_month', ym)
  if (error) throw new Error(error.message)
  return (data ?? []) as Budget[]
}

export function useBudgets(ym: YearMonth) {
  const { householdId } = useHousehold()
  return useQuery({ queryKey: ['budgets', householdId, ym], queryFn: () => listBudgets(householdId, ym) })
}

/** amount가 null이면 해당 예산 삭제 */
export async function upsertBudget(householdId: string, ym: YearMonth, categoryId: string, amount: number | null): Promise<void> {
  if (amount === null) {
    const { error } = await supabase.from('budgets').delete().match({ household_id: householdId, year_month: ym, category_id: categoryId })
    if (error) throw new Error(error.message)
    return
  }
  const { error } = await supabase
    .from('budgets')
    .upsert({ household_id: householdId, year_month: ym, category_id: categoryId, amount }, { onConflict: 'household_id,year_month,category_id' })
  if (error) throw new Error(error.message)
}

export async function copyBudgetsFromPreviousMonth(householdId: string, ym: YearMonth): Promise<number> {
  const prev = await listBudgets(householdId, shiftMonth(ym, -1))
  if (prev.length === 0) return 0
  const { error } = await supabase.from('budgets').upsert(
    prev.map((b) => ({ household_id: householdId, year_month: ym, category_id: b.category_id, amount: b.amount })),
    { onConflict: 'household_id,year_month,category_id', ignoreDuplicates: true },
  )
  if (error) throw new Error(error.message)
  return prev.length
}
