import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { addTransaction, confirmTransaction, deleteTransaction } from '../../data/transactions'
import { useCategories } from '../../data/categories'
import { useCards } from '../../data/cards'
import { cardLabel } from '../../lib/stats'
import CategoryIcon from '../../components/CategoryIcon'
import { useBackClose } from '../../native/backHandler'
import { useHousehold } from '../../app/HouseholdContext'
import { formatKRW, parseAmountInput } from '../../lib/money'
import { toKstDate } from '../../lib/month'
import type { Transaction, TxType } from '../../lib/types'
import { Button } from '../../components/ui'
import AmountKeypad from './AmountKeypad'

/** 선택한 날짜가 오늘이면 지금 시각, 아니면 그날 정오(KST) */
function occurredAtFor(date: string, nowIso: string): string {
  if (date === toKstDate(nowIso)) return nowIso
  return new Date(`${date}T12:00:00+09:00`).toISOString()
}

export default function AddTransactionSheet({ onClose, initial }: { onClose: () => void; initial?: Transaction }) {
  useBackClose(onClose)
  const { householdId } = useHousehold()
  const { data: categories = [] } = useCategories()
  const qc = useQueryClient()
  const [type, setType] = useState<TxType>(initial?.type ?? 'expense')
  const [digits, setDigits] = useState(initial?.amount != null ? String(initial.amount) : '')
  const [categoryId, setCategoryId] = useState<string | null>(initial?.category_id ?? null)
  const [memo, setMemo] = useState(initial?.memo ?? '')
  const [date, setDate] = useState(toKstDate(initial?.occurred_at ?? new Date().toISOString()))
  const { data: cards = [] } = useCards()
  // 결제수단: 'cash' | 카드 id | null(모름 — 수정할 때 저장된 값을 그대로 둠)
  const [method, setMethod] = useState<string | null>(
    initial ? (initial.payment_method === 'cash' ? 'cash' : initial.card_id ?? null) : 'cash',
  )
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const amount = parseAmountInput(digits)
  const visible = categories.filter((c) => c.type === type)
  const canSave = !!amount && !!categoryId && !busy

  function switchType(t: TxType) {
    setType(t)
    if (categories.find((c) => c.id === categoryId)?.type !== t) setCategoryId(null)
  }

  async function run(fn: () => Promise<unknown>) {
    setBusy(true)
    setError(null)
    try {
      await fn()
      await qc.invalidateQueries({ queryKey: ['tx'] })
      onClose()
    } catch {
      setError('저장하지 못했어요. 다시 시도해 주세요.')
      setBusy(false)
    }
  }

  /** 저장할 결제수단 값. 수입은 없음, 선택 안 했으면(수정) 기존 값 유지 */
  // 알림으로 들어온 내역은 카드 정보가 중복·취소 짝 찾기에 쓰이므로 손대지 않는다
  const fromNotification = initial?.source === 'notification'

  function paymentFields(): { payment_method: Transaction['payment_method']; card_id: string | null; card_issuer: string | null } {
    if (type === 'income') return { payment_method: null, card_id: null, card_issuer: null }
    if (method === 'cash') return { payment_method: 'cash', card_id: null, card_issuer: null }
    const card = cards.find((c) => c.id === method)
    if (card) return { payment_method: 'card', card_id: card.id, card_issuer: card.issuer }
    return { payment_method: initial?.payment_method ?? null, card_id: initial?.card_id ?? null, card_issuer: initial?.card_issuer ?? null }
  }

  function save() {
    if (!amount) return
    const pay = paymentFields()
    if (initial) {
      const keep = fromNotification ? {} : pay
      const occurred_at = date === toKstDate(initial.occurred_at) ? initial.occurred_at : occurredAtFor(date, new Date().toISOString())
      return run(() => confirmTransaction(initial, { type, amount, category_id: categoryId, memo: memo || null, occurred_at, ...keep }))
    }
    return run(() =>
      addTransaction({
        householdId, type, amount, categoryId, memo, occurredAt: occurredAtFor(date, new Date().toISOString()),
        paymentMethod: pay.payment_method, cardId: pay.card_id, cardIssuer: pay.card_issuer,
      }),
    )
  }

  function remove() {
    if (initial && confirm('이 내역을 삭제할까요?')) run(() => deleteTransaction(initial.id))
  }

  return (
    <div className="fixed inset-0 z-20 flex items-end justify-center bg-ink/40 pt-[env(safe-area-inset-top)]" onClick={onClose}>
      <div
        role="dialog"
        aria-label={initial ? '내역 수정' : '기록 추가'}
        className="max-h-[95vh] w-full max-w-xl overflow-y-auto rounded-t-[32px] bg-white p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))]"
        onClick={(e) => e.stopPropagation()}
      >
        {initial?.source === 'notification' && (
          <p className="mb-3 rounded-2xl bg-peach px-4 py-3 text-sm font-medium text-ink">
            {`카드 알림으로 들어온 내역이에요 · ${initial.merchant ?? '가맹점 모름'}`}
          </p>
        )}
        <div className="mb-3 flex gap-1 rounded-2xl bg-cream p-1">
          {(['expense', 'income'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => switchType(t)}
              aria-pressed={type === t}
              className={`flex-1 rounded-xl py-2.5 font-bold transition ${type === t ? (t === 'expense' ? 'bg-white text-ink shadow-sm' : 'bg-white text-income shadow-sm') : 'text-muted'}`}
            >
              {t === 'expense' ? '지출' : '수입'}
            </button>
          ))}
        </div>

        <p className={`mb-4 text-right text-[34px] font-extrabold tabular-nums ${type === 'income' ? 'text-income' : ''}`}>{formatKRW(amount ?? 0)}</p>
        <AmountKeypad value={digits} onChange={setDigits} />

        <div className="mt-4 grid grid-cols-4 gap-2">
          {visible.map((c, i) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setCategoryId(c.id)}
              aria-pressed={categoryId === c.id}
              className={`flex flex-col items-center gap-1 rounded-2xl px-1 py-2 text-xs font-medium transition ${categoryId === c.id ? 'bg-ink text-cream' : 'text-ink'}`}
            >
              <CategoryIcon icon={c.icon} index={i} size="sm" />
              {c.name}
            </button>
          ))}
        </div>

        {type === 'expense' && !fromNotification && (
          <div role="group" aria-label="결제수단" className="mt-4 flex gap-2 overflow-x-auto pb-1">
            {[{ id: 'cash', label: '현금' }, ...cards.map((c) => ({ id: c.id, label: cardLabel(c) }))].map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setMethod(m.id)}
                aria-pressed={method === m.id}
                className={`shrink-0 rounded-full px-4 py-2 text-sm font-semibold transition ${method === m.id ? 'bg-ink text-cream' : 'bg-cream text-ink'}`}
              >
                {m.label}
              </button>
            ))}
          </div>
        )}

        <div className="mt-4 flex gap-2">
          <label className="flex-1">
            <span className="sr-only">메모</span>
            <input aria-label="메모" className="w-full rounded-2xl bg-cream px-4 py-3 outline-none" placeholder="메모" value={memo} onChange={(e) => setMemo(e.target.value)} />
          </label>
          <input aria-label="날짜" type="date" className="rounded-2xl bg-cream px-3" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} />
        </div>

        {error && <p className="mt-2 text-sm text-danger">{error}</p>}
        <div className="mt-4 flex gap-2">
          {initial && <Button variant="danger" type="button" disabled={busy} onClick={remove}>삭제</Button>}
          <Button variant="ghost" className="bg-cream" type="button" disabled={busy} onClick={onClose}>취소</Button>
          {busy ? (
            // 저장하는 동안: 버튼 색은 그대로 두고 동그라미가 돈다
            <button className="flex flex-1 items-center justify-center gap-2 rounded-2xl bg-ink px-4 py-3.5 font-semibold text-cream" type="button" disabled aria-label="저장 중">
              <span aria-hidden className="size-4 animate-spin rounded-full border-2 border-cream/40 border-t-cream" />
              저장 중…
            </button>
          ) : (
            <Button className="flex-1" type="button" disabled={!canSave} onClick={save}>{initial?.status === 'pending' ? '확인' : '저장'}</Button>
          )}
        </div>
      </div>
    </div>
  )
}
