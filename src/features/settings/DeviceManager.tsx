import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { connectThisPhone, disconnectThisPhone, revokeDevice, useDevices } from '../../data/devices'
import { memberName, useHousehold } from '../../app/HouseholdContext'
import { isNativeApp } from '../../native/moaBridge'
import { formatKstDateTime, useBridgeStatus } from '../../native/useBridgeStatus'
import { Button } from '../../components/ui'

export default function DeviceManager() {
  const { householdId, members, userId } = useHousehold()
  const { data: devices = [] } = useDevices()
  const { status, refresh } = useBridgeStatus()
  const qc = useQueryClient()
  const [msg, setMsg] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function run(fn: () => Promise<unknown>, done?: string) {
    setError(null)
    setMsg(null)
    try {
      await fn()
      await qc.invalidateQueries({ queryKey: ['devices'] })
      await refresh()
      if (done) setMsg(done)
    } catch {
      setError('처리하지 못했어요. 다시 시도해 주세요.')
    }
  }

  return (
    <section>
      <ul className="mb-3 divide-y divide-cream">
        {devices.map((d) => (
          <li key={d.id} className="flex items-center gap-2 py-2 text-sm">
            <span className="flex-1">{`${d.name} · ${memberName(members, d.user_id)} · 마지막 수신 ${formatKstDateTime(d.last_seen_at)}`}</span>
            <button type="button" className="text-danger" onClick={() => confirm('이 폰에서 오는 알림을 더 받지 않을까요?') && run(() => revokeDevice(d.id))}>끊기</button>
          </li>
        ))}
      </ul>
      {!isNativeApp() && <p className="text-xs text-muted">알림 자동 기록은 안드로이드 moa 앱에서 연결할 수 있어요</p>}
      {status && !status.connected && (
        <Button onClick={() => run(() => connectThisPhone(householdId, `${memberName(members, userId)}의 폰`), '이 폰의 카드 알림이 가계부로 들어와요')}>
          이 폰 알림 연결
        </Button>
      )}
      {status?.connected && (
        <div className="text-sm">
          <p className="mb-2 text-muted">{`대기 중 ${status.queued}건 · 마지막 전송 ${formatKstDateTime(status.lastSentAt)}`}</p>
          <Button variant="ghost" className="bg-cream" onClick={() => confirm('이 폰의 알림을 더 보내지 않을까요?') && run(disconnectThisPhone)}>이 폰 연결 해제</Button>
        </div>
      )}
      {msg && <p className="mt-2 text-sm text-ink font-semibold">{msg}</p>}
      {error && <p className="mt-2 text-sm text-danger">{error}</p>}
    </section>
  )
}
