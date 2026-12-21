import { useQuery } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import type { Card } from '../lib/types'
import { useHousehold } from '../app/HouseholdContext'

export function useCards() {
  const { householdId } = useHousehold()
  return useQuery({
    queryKey: ['cards', householdId],
    queryFn: async () => {
      const { data, error } = await supabase.from('cards').select('id, household_id, owner_id, issuer, last4, nickname, monthly_goal').eq('household_id', householdId).order('created_at')
      if (error) throw new Error(error.message)
      return (data ?? []) as Card[]
    },
  })
}

export async function createCard(householdId: string, input: { issuer: Card['issuer']; last4: string | null; nickname: string | null; ownerId: string; monthlyGoal?: number | null }): Promise<void> {
  const { error } = await supabase.from('cards').insert({
    household_id: householdId, issuer: input.issuer, last4: input.last4, nickname: input.nickname, owner_id: input.ownerId,
    monthly_goal: input.monthlyGoal ?? null,
  })
  if (error) throw new Error(error.message)
}

export async function deleteCard(id: string): Promise<void> {
  const { error } = await supabase.from('cards').delete().eq('id', id)
  if (error) throw new Error(error.message)
}

/** 카드 실적 목표 바꾸기 (null 이면 목표 없음) */
export async function setCardGoal(id: string, monthlyGoal: number | null): Promise<void> {
  const { error } = await supabase.from('cards').update({ monthly_goal: monthlyGoal }).eq('id', id)
  if (error) throw new Error(error.message)
}
