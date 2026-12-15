import { createContext, useContext } from 'react'
import type { Member } from '../lib/types'

export interface HouseholdCtx {
  householdId: string
  householdName: string
  userId: string
  members: Member[]
}

export const HouseholdContext = createContext<HouseholdCtx | null>(null)

export function useHousehold(): HouseholdCtx {
  const v = useContext(HouseholdContext)
  if (!v) throw new Error('useHousehold outside HouseholdContext')
  return v
}

export function memberName(members: Member[], userId: string | null): string {
  return members.find((m) => m.user_id === userId)?.display_name ?? '알 수 없음'
}
