import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { addTransaction, confirmTransaction, deleteTransaction } from '../../data/transactions'
import { useCategories } from '../../data/categories'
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
  const { householdId } = useHousehold()
  const { data: categories = [] } = useCategories()
  const qc = useQueryClient()
  const [type, setType] = useState<TxType>(initial?.type ?? 'expense')
  const [digits, setDigits] = useState(initial?.amount != null ? String(initial.amount) : '')
  const [categoryId, setCategoryId] = useState<string | null>(initial?.category_id ?? null)
  const [memo, setMemo] = useState(initial?.memo ?? '')
  const [date, setDate] = useState(toKstDate(initial?.occurred_at ?? new Date().toISOString()))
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

  function save() {
    if (!amount) return
    if (initial) {
      const occurred_at = date === toKstDate(initial.occurred_at) ? initial.occurred_at : occurredAtFor(date, new Date().toISOString())
      return run(() => confirmTransaction(initial, { type, amount, category_id: categoryId, memo: memo || null, occurred_at }))
    }
    return run(() =>
      addTransaction({ householdId, type, amount, categoryId, memo, occurredAt: occurredAtFor(date, new Date().toISOString()) }),
    )
  }

  function remove() {
    if (initial && confirm('이 내역을 삭제할까요?')) run(() => deleteTransaction(initial.id))
  }

  return (
    <div className="fixed inset-0 z-20 flex items-end justify-center bg-black/30 pt-[env(safe-area-inset-top)]" onClick={onClose}>
      <div
        role="dialog"
        aria-label={initial ? '내역 수정' : '기록 추가'}
        className="max-h-[95vh] w-full max-w-xl overflow-y-auto rounded-t-2xl bg-white p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]"
        onClick={(e) => e.stopPropagation()}
      >
        {initial?.source === 'notification' && (
          <p className="mb-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
            {`카드 알림으로 들어온 내역이에요 · ${initial.merchant ?? '가맹점 모름'}`}
          </p>
        )}
        <div className="mb-3 flex gap-2">
          {(['expense', 'income'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => switchType(t)}
              aria-pressed={type === t}
              className={`flex-1 rounded-xl py-2 font-semibold ${type === t ? (t === 'expense' ? 'bg-red-50 text-red-700' : 'bg-blue-50 text-blue-700') : 'bg-gray-50 text-gray-500'}`}
            >
              {t === 'expense' ? '지출' : '수입'}
            </button>
          ))}
        </div>

        <p className="mb-3 text-right text-3xl font-bold">{formatKRW(amount ?? 0)}</p>
        <AmountKeypad value={digits} onChange={setDigits} />

        <div className="mt-4 grid grid-cols-4 gap-2">
          {visible.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setCategoryId(c.id)}
              aria-pressed={categoryId === c.id}
              className={`rounded-xl px-1 py-2 text-xs ${categoryId === c.id ? 'bg-teal-700 text-white' : 'bg-gray-50 text-gray-700'}`}
            >
              <span className="block text-lg" aria-hidden>{c.icon}</span>
              {c.name}
            </button>
          ))}
        </div>

        <div className="mt-4 flex gap-2">
          <label className="flex-1">
            <span className="sr-only">메모</span>
            <input aria-label="메모" className="w-full rounded-xl border border-gray-300 px-3 py-2" placeholder="메모" value={memo} onChange={(e) => setMemo(e.target.value)} />
          </label>
          <input aria-label="날짜" type="date" className="rounded-xl border border-gray-300 px-2" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} />
        </div>

        {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
        <div className="mt-4 flex gap-2">
          {initial && <Button variant="danger" type="button" onClick={remove}>삭제</Button>}
          <Button variant="ghost" type="button" onClick={onClose}>취소</Button>
          <Button className="flex-1" type="button" disabled={!canSave} onClick={save}>{initial?.status === 'pending' ? '확인' : '저장'}</Button>
        </div>
      </div>
    </div>
  )
}
