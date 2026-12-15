import { useQuery } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import { useHousehold } from '../app/HouseholdContext'
import { MoaBridge } from '../native/moaBridge'

export interface Device {
  id: string
  household_id: string
  user_id: string
  name: string
  created_at: string
  last_seen_at: string | null
  revoked_at: string | null
}

export const DEVICE_ID_KEY = 'moa.deviceId'

export function useDevices() {
  const { householdId } = useHousehold()
  return useQuery({
    queryKey: ['devices', householdId],
    queryFn: async () => {
      const { data, error } = await supabase.from('devices')
        .select('id, household_id, user_id, name, created_at, last_seen_at, revoked_at')
        .eq('household_id', householdId).is('revoked_at', null).order('created_at')
      if (error) throw new Error(error.message)
      return (data ?? []) as Device[]
    },
  })
}

export async function registerDevice(householdId: string, name: string): Promise<{ deviceId: string; deviceKey: string }> {
  const { data, error } = await supabase.rpc('register_device', { p_household_id: householdId, p_name: name })
  if (error) throw new Error(error.message)
  const row = (data as Array<{ device_id: string; device_key: string }>)[0]
  return { deviceId: row.device_id, deviceKey: row.device_key }
}

export async function revokeDevice(id: string): Promise<void> {
  const { error } = await supabase.rpc('revoke_device', { p_device_id: id })
  if (error) throw new Error(error.message)
}

/** 이 폰을 기기로 등록하고 열쇠를 폰에 넘긴다. 등록된 기기 id를 돌려준다. */
export async function connectThisPhone(householdId: string, name: string): Promise<string> {
  const { deviceId, deviceKey } = await registerDevice(householdId, name)
  await MoaBridge.connect({
    deviceKey,
    supabaseUrl: import.meta.env.VITE_SUPABASE_URL ?? '',
    anonKey: import.meta.env.VITE_SUPABASE_ANON_KEY ?? '',
  })
  localStorage.setItem(DEVICE_ID_KEY, deviceId)
  return deviceId
}

/** 이 폰 연결 해제: 폰에서 열쇠를 지우고 서버에서도 끊는다 */
export async function disconnectThisPhone(): Promise<void> {
  await MoaBridge.disconnect()
  const id = localStorage.getItem(DEVICE_ID_KEY)
  if (id) await revokeDevice(id)
  localStorage.removeItem(DEVICE_ID_KEY)
}
