import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ingestNotification, listRecentRawNotifications, processNotifications, type RawNotificationRow } from '../../data/notifications'
import { useHousehold } from '../../app/HouseholdContext'
import { KAKAO_PACKAGE } from '../../notifications/parse'
import { BANK_APP_PACKAGES, BANK_NAMES } from '../../notifications/bank'

// 은행은 은행마다 앱이 달라 은행별로 고른다 (같은 은행 앱이 여럿이면 첫 번째)
const BANK_APPS = Object.entries(BANK_APP_PACKAGES)
  .filter(([, bank], i, all) => all.findIndex(([, b]) => b === bank) === i)
  .map(([pkg, bank]) => ({ value: pkg, label: `${BANK_NAMES[bank]} 앱` }))

const APPS = [
  { value: 'card-app', label: '카드사 앱' },
  { value: KAKAO_PACKAGE, label: '카카오톡' },
  ...BANK_APPS,
]

const STATUS_LABEL: Record<string, string> = { new: '대기', processing: '처리 중', parsed: '기록됨', ignored: '건너뜀', failed: '해석 실패' }

function resultText(r: RawNotificationRow | undefined): string {
  if (!r) return '처리 결과를 찾지 못했어요. 잠시 후 목록을 확인해 주세요.'
  if (r.status === 'parsed') return r.transaction_id ? '내역을 만들었어요. 확인 필요 목록에서 볼 수 있어요.' : '취소 알림으로 처리했어요.'
  if (r.status === 'ignored') return `결제 알림으로 보지 않았어요 (${r.parse_error ?? '사유 없음'})`
  if (r.status === 'failed') return `해석하지 못했어요 (${r.parse_error ?? '사유 없음'}). 원문을 확인 필요 목록에 넣었어요.`
  return `상태: ${STATUS_LABEL[r.status] ?? r.status}`
}

/** 알림 문구를 붙여넣어 해석 결과를 시험하는 화면 (안드로이드 앱 전에도 사용 가능) */
export default function NotificationLab() {
  const { householdId } = useHousehold()
  const qc = useQueryClient()
  const [app, setApp] = useState('card-app')
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<string | null>(null)
  const { data: recent = [] } = useQuery({
    queryKey: ['raw-notifications', householdId],
    queryFn: () => listRecentRawNotifications(householdId),
  })

  async function test() {
    setBusy(true)
    setResult(null)
    try {
      const id = await ingestNotification(householdId, app, title.trim(), body.trim(), new Date().toISOString())
      await processNotifications(householdId)
      await qc.invalidateQueries({ queryKey: ['tx'] })
      const rows = await listRecentRawNotifications(householdId)
      qc.setQueryData(['raw-notifications', householdId], rows)
      setResult(resultText(rows.find((r) => r.id === id)))
      setBody('')
    } catch {
      setResult('시험하지 못했어요. 네트워크를 확인하고 다시 시도해 주세요.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="text-sm">
      <p className="mb-2 text-xs text-muted">카드 결제·은행 입출금 알림 문구를 붙여넣으면 어떻게 기록되는지 시험할 수 있어요. 실제 장부에 기록돼요.</p>
      <div className="grid gap-2">
        <select aria-label="받은 앱" className="rounded-2xl bg-cream px-3 py-2.5 outline-none" value={app} onChange={(e) => setApp(e.target.value)}>
          {APPS.map((a) => <option key={a.value} value={a.value}>{a.label}</option>)}
        </select>
        <input aria-label="제목" placeholder="알림 제목 (예: KB국민카드)" className="rounded-2xl bg-cream px-3 py-2.5 outline-none" value={title} onChange={(e) => setTitle(e.target.value)} />
        <textarea aria-label="알림 내용" rows={4} placeholder="알림 내용을 붙여넣으세요" className="rounded-2xl bg-cream px-3 py-2.5 outline-none" value={body} onChange={(e) => setBody(e.target.value)} />
        <button type="button" disabled={busy || !body.trim()} onClick={test} className="rounded-2xl bg-ink py-2.5 font-semibold text-cream disabled:bg-[#D9CFC3]">시험하기</button>
      </div>
      {result && <p role="status" className="mt-2 rounded-2xl bg-mint p-3 text-ink">{result}</p>}

      {recent.length > 0 && (
        <details className="mt-3">
          <summary className="cursor-pointer text-muted">최근 받은 알림 {recent.length}개</summary>
          <ul className="mt-2 divide-y divide-cream">
            {recent.map((r) => (
              <li key={r.id} className="py-2">
                <span className="mr-1 rounded-full bg-cream px-2 py-0.5 text-xs font-semibold">{STATUS_LABEL[r.status] ?? r.status}</span>
                <span className="text-xs text-muted">{r.title}</span>
                <p className="whitespace-pre-wrap break-all text-xs">{r.body}</p>
                {r.parse_error && <p className="text-xs text-[#B7701F]">{r.parse_error}</p>}
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  )
}
