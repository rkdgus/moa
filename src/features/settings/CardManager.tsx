import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { createCard, deleteCard, setCardGoal, useCards } from '../../data/cards'
import { cardLabel } from '../../lib/stats'
import { formatKRW } from '../../lib/money'
import { memberName, useHousehold } from '../../app/HouseholdContext'
import { ISSUER_NAMES, type Issuer } from '../../notifications/parse'

/** "300,000" · "30만" 같은 입력을 원으로. 비었거나 0이면 null */
function toWon(v: string): number | null {
  const t = v.replace(/[\s,원]/g, '')
  const man = /^(\d+)만$/.exec(t)
  const n = man ? Number(man[1]) * 10000 : Number(t)
  return Number.isFinite(n) && n > 0 ? Math.round(n) : null
}

export default function CardManager() {
  const { householdId, members, userId } = useHousehold()
  const { data: cards = [] } = useCards()
  const qc = useQueryClient()
  const [issuer, setIssuer] = useState<Issuer>('kb')
  const [last4, setLast4] = useState('')
  const [nickname, setNickname] = useState('')
  const [ownerId, setOwnerId] = useState(userId)
  const [goal, setGoal] = useState('')
  const [editing, setEditing] = useState<string | null>(null)
  const [editGoal, setEditGoal] = useState('')
  const [error, setError] = useState<string | null>(null)
  const last4Valid = last4 === '' || /^\d{4}$/.test(last4)

  async function run(fn: () => Promise<void>) {
    setError(null)
    try {
      await fn()
      await qc.invalidateQueries({ queryKey: ['cards'] })
    } catch {
      setError('저장하지 못했어요. 다시 시도해 주세요.')
    }
  }

  return (
    <section>
      <p className="mb-2 text-xs text-muted">카드를 등록하면 알림으로 들어온 결제가 카드 주인 이름으로 기록돼요. 끝 4자리는 알림에 번호가 나오는 카드만 적으면 돼요. 실적 목표를 정하면 홈 화면에서 이번 달 얼마나 채웠는지 보여 줘요.</p>
      <ul className="mb-3 divide-y divide-cream">
        {cards.map((c) => (
          <li key={c.id} className="flex flex-wrap items-center gap-2 py-2 text-sm">
            <span className="flex-1">
              {[ISSUER_NAMES[c.issuer], c.last4, c.nickname].filter(Boolean).join(' · ')}
              <span className="ml-1 text-muted">({c.owner_id ? memberName(members, c.owner_id) : "공용 · 알림 받은 사람으로 기록"})</span>
            </span>
            <button
              type="button"
              aria-label={`${cardLabel(c)} 실적 목표`}
              className="rounded-full bg-cream px-2.5 py-1 text-xs font-semibold"
              onClick={() => { setEditing(c.id); setEditGoal(c.monthly_goal ? String(c.monthly_goal) : '') }}
            >
              {c.monthly_goal ? `실적 ${formatKRW(c.monthly_goal)}` : '실적 설정'}
            </button>
            <button type="button" className="text-danger" onClick={() => confirm('이 카드를 삭제할까요? 기존 내역은 그대로 남아요.') && run(() => deleteCard(c.id))}>삭제</button>
            {editing === c.id && (
              <form
                className="flex w-full basis-full items-center gap-2 pt-2"
                onSubmit={(e) => {
                  e.preventDefault()
                  run(() => setCardGoal(c.id, toWon(editGoal))).then(() => setEditing(null))
                }}
              >
                <input aria-label="실적 목표 (원)" inputMode="numeric" placeholder="예: 300,000 (비우면 목표 없음)" className="min-w-0 flex-1 rounded-2xl bg-cream px-3 py-2 outline-none" value={editGoal} onChange={(e) => setEditGoal(e.target.value)} autoFocus />
                <button type="submit" aria-label="목표 저장" className="rounded-2xl bg-ink px-3 py-2 font-semibold text-cream">저장</button>
              </form>
            )}
          </li>
        ))}
        {cards.length === 0 && <li className="py-2 text-sm text-muted">등록된 카드가 없어요</li>}
      </ul>
      <form
        className="grid grid-cols-2 gap-2 text-sm"
        onSubmit={(e) => {
          e.preventDefault()
          run(() => createCard(householdId, { issuer, last4: last4 || null, nickname: nickname.trim() || null, ownerId, monthlyGoal: toWon(goal) })).then(() => {
            setLast4('')
            setNickname('')
            setGoal('')
          })
        }}
      >
        <select aria-label="카드사" className="rounded-2xl bg-cream px-3 py-2.5 outline-none" value={issuer} onChange={(e) => setIssuer(e.target.value as Issuer)}>
          {(Object.keys(ISSUER_NAMES) as Issuer[]).map((i) => <option key={i} value={i}>{ISSUER_NAMES[i]}</option>)}
        </select>
        <select aria-label="주인" className="rounded-2xl bg-cream px-3 py-2.5 outline-none" value={ownerId} onChange={(e) => setOwnerId(e.target.value)}>
          {members.map((m) => <option key={m.user_id} value={m.user_id}>{m.display_name}</option>)}
        </select>
        <input aria-label="끝 4자리" inputMode="numeric" maxLength={4} placeholder="끝 4자리 (선택)" className="rounded-2xl bg-cream px-3 py-2.5 outline-none" value={last4} onChange={(e) => setLast4(e.target.value.trim())} />
        <input aria-label="별칭" placeholder="별칭 (선택)" className="rounded-2xl bg-cream px-3 py-2.5 outline-none" value={nickname} onChange={(e) => setNickname(e.target.value)} />
        <input aria-label="새 카드 실적 목표 (원)" inputMode="numeric" placeholder="한 달 실적 목표 (선택, 원)" className="col-span-2 rounded-2xl bg-cream px-3 py-2.5 outline-none" value={goal} onChange={(e) => setGoal(e.target.value)} />
        <button type="submit" disabled={!last4Valid} className="col-span-2 rounded-2xl bg-ink py-2.5 font-semibold text-cream disabled:bg-[#D9CFC3]">카드 추가</button>
      </form>
      {!last4Valid && <p className="mt-1 text-sm text-danger">끝 4자리는 숫자 4개로 적어 주세요</p>}
      {error && <p className="mt-1 text-sm text-danger">{error}</p>}
    </section>
  )
}
