import { createContext, createElement, useContext, useEffect, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { useQuery } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import type { Member } from '../lib/types'

interface SessionState {
  session: Session | null
  loading: boolean
}

const SessionContext = createContext<SessionState>({ session: null, loading: true })

/** 로그인 세션을 한 곳에서 불러와 앱 전체에 공유한다 */
export function SessionProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<SessionState>({ session: null, loading: true })
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setState({ session: data.session, loading: false }))
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setState({ session: s, loading: false }))
    return () => data.subscription.unsubscribe()
  }, [])
  return createElement(SessionContext.Provider, { value: state }, children)
}

export function useSession(): SessionState {
  return useContext(SessionContext)
}

export interface HouseholdInfo {
  household: { id: string; name: string } | null
  members: Member[]
  loading: boolean
}

/** 사용자가 가장 최근에 합류한 장부 (1단계는 장부 1개 사용을 가정) */
export function useCurrentHousehold(userId: string | undefined): HouseholdInfo {
  const q = useQuery({
    queryKey: ['household', userId],
    enabled: !!userId,
    queryFn: async () => {
      const { data: mine, error } = await supabase
        .from('household_members')
        .select('household_id, households(id, name)')
        .eq('user_id', userId!)
        .order('created_at', { ascending: false })
        .limit(1)
      if (error) throw error
      const row = mine?.[0] as unknown as { households: { id: string; name: string } } | undefined
      if (!row) return { household: null, members: [] as Member[] }
      const { data: members, error: e2 } = await supabase
        .from('household_members')
        .select('household_id, user_id, role, display_name')
        .eq('household_id', row.households.id)
        .order('created_at')
      if (e2) throw e2
      return { household: row.households, members: (members ?? []) as Member[] }
    },
  })
  return { household: q.data?.household ?? null, members: q.data?.members ?? [], loading: !!userId && q.isLoading }
}

export async function createHousehold(name: string, displayName: string): Promise<string> {
  const { data, error } = await supabase.rpc('create_household', { p_name: name, p_display_name: displayName })
  if (error) throw new Error(error.message)
  return data as string
}

export async function createInviteLink(householdId: string): Promise<string> {
  const { data, error } = await supabase.rpc('create_invite', { p_household_id: householdId })
  if (error) throw new Error(error.message)
  return `${location.origin}/invite/${data}`
}

export async function acceptInvite(token: string, displayName: string): Promise<string> {
  const { data, error } = await supabase.rpc('accept_invite', { p_token: token, p_display_name: displayName })
  if (error) throw new Error(error.message)
  return data as string
}

export async function signInWithEmail(email: string, next: string): Promise<void> {
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: { emailRedirectTo: `${location.origin}${next}` },
  })
  if (error) throw new Error(error.message)
}

/** 이메일 + 비밀번호 로그인 (안드로이드 앱처럼 메일 링크가 앱으로 돌아오지 않을 때) */
export async function signInWithPassword(email: string, password: string): Promise<void> {
  const { error } = await supabase.auth.signInWithPassword({ email, password })
  if (error) throw new Error(error.message)
}

/** 로그인한 사용자의 비밀번호 설정/변경 */
export async function setPassword(password: string): Promise<void> {
  const { error } = await supabase.auth.updateUser({ password })
  if (error) throw new Error(error.message)
}

export async function signOut(): Promise<void> {
  await supabase.auth.signOut()
}
