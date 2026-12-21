import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { createRecurring, deleteRecurring, setRecurringActive, useRecurring } from '../../data/recurring'
import { useCategories } from '../../data/categories'
import { useCards } from '../../data/cards'
import { useHousehold } from '../../app/HouseholdContext'
import { cardLabel } from '../../lib/stats'
import { formatKRW } from '../../lib/money'
import { nextDue, startYmFor } from '../../lib/recurring'
import { toKstDate } from '../../lib/month'

const DAYS = Array.from({ length: 31 }, (_, i) => i + 1)

/** "2027-01-20T…" → "1월 20일" (KST) */
function dayLabel(iso: string): string {
  const [, m, d] = toKstDate(iso).split('-').map(Number)
  return `${m}월 ${d}일`
}

/** 관리비·월세·보험료처럼 매달 나가는 돈을 정해 두면 그 날에 자동으로 기록된다 */
export default function RecurringManager() {
  const { householdId } = useHousehold()
  const { data: rules = [] } = useRecurring()
  const { data: categories = [] } = useCategories()
  const { data: cards = [] } = useCards()
  const qc = useQueryClient()
  const [name, setName] = useState('')
  const [amount, setAmount] = useState('')
  const [day, setDay] = useState(25)
  const [categoryId, setCategoryId] = useState('')
  const [method, setMethod] = useState('bank')
  const [needsConfirm, setNeedsConfirm] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const won = Number(amount.replace(/[\s,원]/g, ''))
  const valid = name.trim() !== '' && Number.isInteger(won) && won > 0

  async function run(fn: () => Promise<void>) {
    setError(null)
    try {
      await fn()
      await qc.invalidateQueries({ queryKey: ['recurring'] })
    } catch {
      setError('저장하지 못했어요. 다시 시도해 주세요.')
    }
  }

  const methodLabel = (m: string | null, cardId: string | null) => {
    if (m === 'card') { const c = cards.find((x) => x.id === cardId); return c ? cardLabel(c) : '카드' }
    return m === 'bank' ? '계좌이체' : m === 'cash' ? '현금' : null
  }

  return (
    <section className="text-sm">
      <p className="mb-2 text-xs text-muted">
        관리비·월세·보험료·구독료처럼 매달 나가는 돈을 정해 두면 그 날에 자동으로 기록돼요. 같은 날 앞뒤로 같은 금액의 카드·은행 알림이 오면 한 번만 기록해요.
      </p>
      <ul className="mb-3 divide-y divide-cream">
        {rules.map((r) => (
          <li key={r.id} className="flex items-center gap-2 py-2">
            <span className={`min-w-0 flex-1 ${r.active ? '' : 'opacity-50'}`}>
              <span className="block truncate font-medium">{r.name}</span>
              <span className="block text-xs text-muted">
                {[`${formatKRW(r.amount)} · 매월 ${r.day_of_month}일`, methodLabel(r.payment_method, r.card_id), r.needs_confirm ? '금액 확인' : null,
                  r.active ? `다음 ${dayLabel(nextDue(r))}` : '멈춤'].filter(Boolean).join(' · ')}
              </span>
            </span>
            <button type="button" aria-label={`${r.name} ${r.active ? '멈추기' : '다시 시작'}`} className="rounded-full bg-cream px-2.5 py-1 text-xs font-semibold"
              onClick={() => run(() => setRecurringActive(r.id, !r.active))}>
              {r.active ? '멈추기' : '다시 시작'}
            </button>
            <button type="button" aria-label={`${r.name} 삭제`} className="text-danger"
              onClick={() => confirm(`'${r.name}' 고정지출을 삭제할까요? 이미 기록된 내역은 그대로 남아요.`) && run(() => deleteRecurring(r.id))}>
              삭제
            </button>
          </li>
        ))}
        {rules.length === 0 && <li className="py-2 text-muted">정해 둔 고정지출이 없어요</li>}
      </ul>

      <form
        className="grid grid-cols-2 gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          if (!valid) return
          const card = method.startsWith('card:') ? method.slice(5) : null
          run(() => createRecurring({
            household_id: householdId, name: name.trim(), amount: won, day_of_month: day, category_id: categoryId || null,
            payment_method: card ? 'card' : (method as 'bank' | 'cash'), card_id: card, needs_confirm: needsConfirm, start_ym: startYmFor(day),
          })).then(() => { setName(''); setAmount(''); setNeedsConfirm(false) })
        }}
      >
        <input aria-label="이름" placeholder="이름 (예: 관리비)" className="rounded-2xl bg-cream px-3 py-2.5 outline-none" value={name} onChange={(e) => setName(e.target.value)} />
        <input aria-label="금액 (원)" inputMode="numeric" placeholder="금액 (원)" className="rounded-2xl bg-cream px-3 py-2.5 outline-none" value={amount} onChange={(e) => setAmount(e.target.value)} />
        <select aria-label="매월 날짜" className="rounded-2xl bg-cream px-3 py-2.5 outline-none" value={day} onChange={(e) => setDay(Number(e.target.value))}>
          {DAYS.map((d) => <option key={d} value={d}>매월 {d === 31 ? '말일' : `${d}일`}</option>)}
        </select>
        <select aria-label="카테고리" className="rounded-2xl bg-cream px-3 py-2.5 outline-none" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
          <option value="">카테고리 (선택)</option>
          {categories.filter((c) => c.type === 'expense').map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <select aria-label="결제수단" className="col-span-2 rounded-2xl bg-cream px-3 py-2.5 outline-none" value={method} onChange={(e) => setMethod(e.target.value)}>
          <option value="bank">계좌이체·자동이체</option>
          <option value="cash">현금</option>
          {cards.map((c) => <option key={c.id} value={`card:${c.id}`}>{cardLabel(c)}</option>)}
        </select>
        <label className="col-span-2 flex items-center gap-2 text-xs">
          <input type="checkbox" checked={needsConfirm} onChange={(e) => setNeedsConfirm(e.target.checked)} />
          매달 금액이 달라요 (확인할 결제로 넣기)
        </label>
        <button type="submit" disabled={!valid} className="col-span-2 rounded-2xl bg-ink py-2.5 font-semibold text-cream disabled:bg-[#D9CFC3]">고정지출 추가</button>
      </form>
      {error && <p className="mt-1 text-danger">{error}</p>}
    </section>
  )
}
