import { Link } from 'react-router-dom'
import { MoaBridge } from '../native/moaBridge'
import { useBridgeStatus } from '../native/useBridgeStatus'

/** 앱 안에서만: 알림 수집에 남은 할 일 안내 */
export default function NativeSetupBanner() {
  const { status } = useBridgeStatus()
  if (!status) return null
  const items: Array<{ text: string; action: React.ReactNode }> = []
  if (!status.listenerEnabled) {
    items.push({ text: '카드·은행 알림을 읽으려면 알림 접근을 허용해 주세요', action: <button type="button" className="font-semibold underline" onClick={() => void MoaBridge.openListenerSettings()}>허용하러 가기</button> })
  } else {
    if (status.revoked) items.push({ text: `이 폰 연결이 끊겼어요. 다시 연결하면 쌓인 알림 ${status.queued}건을 보내요`, action: <Link className="font-semibold underline" to="/settings">다시 연결</Link> })
    else if (!status.connected) items.push({ text: '설정에서 이 폰 알림을 연결해 주세요', action: <Link className="font-semibold underline" to="/settings">연결하기</Link> })
    if (!status.batteryOptimizationIgnored) items.push({ text: '알림이 빠지지 않게 배터리 최적화에서 빼 주세요', action: <button type="button" className="font-semibold underline" onClick={() => void MoaBridge.requestIgnoreBatteryOptimization()}>설정 열기</button> })
  }
  if (items.length === 0) return null
  return (
    <div className="mx-4 mt-3 space-y-2">
      {items.map((i) => (
        <div key={i.text} className="flex items-center gap-2 rounded-2xl bg-peach p-3.5 text-sm font-medium text-ink">
          <span className="flex-1">{i.text}</span>
          {i.action}
        </div>
      ))}
    </div>
  )
}
