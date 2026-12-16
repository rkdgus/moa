import { useCallback, useEffect, useRef } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { processNotifications } from '../data/notifications'
import { useHousehold } from './HouseholdContext'

/** 열려 있는 동안 이 간격으로 새 알림을 처리한다 */
export const PROCESS_INTERVAL_MS = 30_000

/** 앱을 열거나 다시 볼 때, 그리고 열려 있는 동안 주기적으로 쌓인 카드 알림을 처리한다 (동시에 한 번만) */
export function useNotificationProcessor(): () => Promise<void> {
  const { householdId } = useHousehold()
  const qc = useQueryClient()
  const running = useRef(false)

  const run = useCallback(async () => {
    if (running.current) return
    running.current = true
    try {
      const { processed } = await processNotifications(householdId)
      if (processed > 0) {
        await qc.invalidateQueries({ queryKey: ['tx'] })
        await qc.invalidateQueries({ queryKey: ['raw-notifications'] })
      }
    } catch {
      // 네트워크 오류 등은 다음 기회에 다시 시도
    } finally {
      running.current = false
    }
  }, [householdId, qc])

  useEffect(() => {
    run()
    // 안드로이드 앱(WebView)은 다시 열 때 focus 대신 visibilitychange만 온다
    const onVisible = () => { if (document.visibilityState === 'visible') run() }
    const timer = setInterval(() => { if (document.visibilityState !== 'hidden') run() }, PROCESS_INTERVAL_MS)
    window.addEventListener('focus', run)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      clearInterval(timer)
      window.removeEventListener('focus', run)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [run])

  return run
}
