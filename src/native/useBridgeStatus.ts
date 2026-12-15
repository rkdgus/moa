import { useCallback, useEffect, useState } from 'react'
import { isNativeApp, MoaBridge, type BridgeStatus } from './moaBridge'

/** 앱 안이면 폰 상태(권한·연결·대기열)를, 브라우저면 null. 앱이 다시 보일 때 새로 읽는다. */
export function useBridgeStatus(): { status: BridgeStatus | null; refresh: () => Promise<void> } {
  const [status, setStatus] = useState<BridgeStatus | null>(null)
  const refresh = useCallback(async () => {
    if (!isNativeApp()) return
    try {
      setStatus(await MoaBridge.getStatus())
    } catch {
      setStatus(null)
    }
  }, [])
  useEffect(() => {
    void refresh()
    const onVisible = () => { if (document.visibilityState === 'visible') void refresh() }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [refresh])
  return { status, refresh }
}

/** "2026.12.15 14:30" (한국 시간) */
export function formatKstDateTime(iso: string | null): string {
  if (!iso) return '아직 없음'
  const d = new Date(new Date(iso).getTime() + 9 * 3600 * 1000)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getUTCFullYear()}.${p(d.getUTCMonth() + 1)}.${p(d.getUTCDate())} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}`
}
