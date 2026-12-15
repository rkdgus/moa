import { useCallback, useEffect, useRef } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { processNotifications } from '../data/notifications'
import { useHousehold } from './HouseholdContext'

/** 앱을 열거나 다시 볼 때 쌓인 카드 알림을 처리한다 (동시에 한 번만) */
export function useNotificationProcessor(): () => Promise<void> {
  const { householdId } = useHousehold()
  const qc = useQueryClient()
  const running = useRef(false)

  const run = useCallback(async () => {
    if (running.current) return
    running.current = true
    try {
      const { processed } = await processNotifications(householdId)
      if (processed > 0) await qc.invalidateQueries({ queryKey: ['tx'] })
    } catch {
      // 네트워크 오류 등은 다음 기회에 다시 시도
    } finally {
      running.current = false
    }
  }, [householdId, qc])

  useEffect(() => {
    run()
    window.addEventListener('focus', run)
    return () => window.removeEventListener('focus', run)
  }, [run])

  return run
}
