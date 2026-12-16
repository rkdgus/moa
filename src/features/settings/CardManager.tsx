import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { createCard, deleteCard, useCards } from '../../data/cards'
import { memberName, useHousehold } from '../../app/HouseholdContext'
import { ISSUER_NAMES, type Issuer } from '../../notifications/parse'

export default function CardManager() {
  const { householdId, members, userId } = useHousehold()
  const { data: cards = [] } = useCards()
  const qc = useQueryClient()
  const [issuer, setIssuer] = useState<Issuer>('kb')
  const [last4, setLast4] = useState('')
  const [nickname, setNickname] = useState('')
  const [ownerId, setOwnerId] = useState(userId)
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
      <p className="mb-2 text-xs text-muted">카드를 등록하면 알림으로 들어온 결제가 카드 주인 이름으로 기록돼요. 끝 4자리는 알림에 번호가 나오는 카드만 적으면 돼요.</p>
      <ul className="mb-3 divide-y divide-cream">
        {cards.map((c) => (
          <li key={c.id} className="flex items-center gap-2 py-2 text-sm">
            <span className="flex-1">
              {[ISSUER_NAMES[c.issuer], c.last4, c.nickname].filter(Boolean).join(' · ')}
              <span className="ml-1 text-muted">({c.owner_id ? memberName(members, c.owner_id) : "공용 · 알림 받은 사람으로 기록"})</span>
            </span>
            <button type="button" className="text-danger" onClick={() => confirm('이 카드를 삭제할까요? 기존 내역은 그대로 남아요.') && run(() => deleteCard(c.id))}>삭제</button>
          </li>
        ))}
        {cards.length === 0 && <li className="py-2 text-sm text-muted">등록된 카드가 없어요</li>}
      </ul>
      <form
        className="grid grid-cols-2 gap-2 text-sm"
        onSubmit={(e) => {
          e.preventDefault()
          run(() => createCard(householdId, { issuer, last4: last4 || null, nickname: nickname.trim() || null, ownerId })).then(() => {
            setLast4('')
            setNickname('')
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
        <button type="submit" disabled={!last4Valid} className="col-span-2 rounded-2xl bg-ink py-2.5 font-semibold text-cream disabled:bg-[#D9CFC3]">카드 추가</button>
      </form>
      {!last4Valid && <p className="mt-1 text-sm text-danger">끝 4자리는 숫자 4개로 적어 주세요</p>}
      {error && <p className="mt-1 text-sm text-danger">{error}</p>}
    </section>
  )
}
