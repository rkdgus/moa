import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useBudgets, upsertBudget, copyBudgetsFromPreviousMonth } from '../../data/budgets'
import { useTransactions } from '../../data/transactions'
import { useCategories } from '../../data/categories'
import { useHousehold } from '../../app/HouseholdContext'
import { useMonthParam } from '../../app/useMonthParam'
import { budgetProgress, summarizeBudgets, type BudgetRow } from '../../lib/budget'
import { formatKRW, parseAmountInput } from '../../lib/money'
import MonthPicker from '../../components/MonthPicker'
import ProgressBar from '../../components/ProgressBar'
import { Button, Page } from '../../components/ui'
import type { Category } from '../../lib/types'
import { useBackClose } from '../../native/backHandler'

function statusText(r: Pick<BudgetRow, 'budget' | 'progress'>) {
  const { remaining, level } = r.progress
  if (r.budget === null || remaining === null) return '예산 없음'
  if (level === 'over') return `${formatKRW(-remaining)} 초과`
  return `${formatKRW(remaining)} 남음`
}

const TEXT_COLOR = { ok: 'text-muted', warn: 'text-[#B7701F]', over: 'text-danger', none: 'text-muted' }

export default function BudgetPage() {
  const [ym, setYm] = useMonthParam()
  const { householdId } = useHousehold()
  const qc = useQueryClient()
  const { data: budgets = [], isLoading } = useBudgets(ym)
  const { data: txs = [] } = useTransactions(ym)
  const { data: categories = [] } = useCategories()
  const [editing, setEditing] = useState<Category | null>(null)
  const [copyMsg, setCopyMsg] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const rows = summarizeBudgets(budgets, txs, categories)
  const shown = new Set(rows.map((r) => r.category.id))
  const rest = categories.filter((c) => c.type === 'expense' && !shown.has(c.id))
  const totalBudget = budgets.reduce((s, b) => s + b.amount, 0)
  const totalSpent = rows.filter((r) => r.budget !== null).reduce((s, r) => s + r.spent, 0)
  const total = budgetProgress(budgets.length ? totalBudget : null, totalSpent)

  const refresh = () => qc.invalidateQueries({ queryKey: ['budgets'] })

  async function copyPrev() {
    setError(null)
    try {
      const n = await copyBudgetsFromPreviousMonth(householdId, ym)
      setCopyMsg(n ? null : '지난달에 설정한 예산이 없어요')
      await refresh()
    } catch {
      setError('예산을 가져오지 못했어요. 다시 시도해 주세요.')
    }
  }

  return (
    <Page title="예산" action={<MonthPicker value={ym} onChange={setYm} />}>
      {!isLoading && budgets.length === 0 && (
        <div className="mb-4 rounded-[28px] bg-white p-5 text-sm text-muted">
          <p className="mb-2">이번 달 예산이 아직 없어요. 카테고리를 눌러 예산을 정하거나 지난달 예산을 가져오세요.</p>
          <Button variant="ghost" onClick={copyPrev}>지난달 예산 가져오기</Button>
          {copyMsg && <p className="mt-2 text-[#B7701F]">{copyMsg}</p>}
        </div>
      )}

      {error && <p role="alert" className="mb-3 text-sm text-danger">{error}</p>}

      {budgets.length > 0 && (
        <section className="mb-3 rounded-[28px] bg-ink p-5 text-cream">
          <p className="text-sm opacity-70">전체 예산 {formatKRW(totalBudget)}</p>
          <p className="mb-2 text-2xl font-bold">{formatKRW(totalSpent)} 사용</p>
          <ProgressBar ratio={total.ratio} level={total.level} label="전체 예산" />
          <p className={`mt-1 text-right text-sm ${TEXT_COLOR[total.level]}`}>{statusText({ budget: totalBudget, progress: total })}</p>
        </section>
      )}

      <ul className="divide-y divide-cream rounded-[28px] bg-white px-[18px]">
        {[...rows, ...rest.map((c) => ({ category: c, budget: null, spent: 0, progress: budgetProgress(null, 0) }))].map((r) => (
          <li key={r.category.id}>
            <button type="button" className="w-full py-3 text-left" onClick={() => setEditing(r.category)}>
              <div className="mb-1 flex justify-between">
                <span className="font-medium">{r.category.icon} {r.category.name}</span>
                <span className="font-bold tabular-nums">
                  {formatKRW(r.spent)}
                  {r.budget !== null && <span className="text-muted"> / {formatKRW(r.budget)}</span>}
                </span>
              </div>
              {r.budget !== null && <ProgressBar ratio={r.progress.ratio} level={r.progress.level} label={`${r.category.name} 예산`} />}
              <p className={`mt-1 text-right text-xs ${TEXT_COLOR[r.progress.level]}`}>{statusText(r)}</p>
            </button>
          </li>
        ))}
      </ul>

      {editing && (
        <BudgetEditor
          category={editing}
          current={budgets.find((b) => b.category_id === editing.id)?.amount ?? null}
          onClose={() => setEditing(null)}
          onSave={async (amount) => {
            await upsertBudget(householdId, ym, editing.id, amount)
            await refresh()
            setEditing(null)
          }}
        />
      )}
    </Page>
  )
}

function BudgetEditor({ category, current, onClose, onSave }: { category: Category; current: number | null; onClose: () => void; onSave: (amount: number | null) => Promise<void> }) {
  useBackClose(onClose)
  const [value, setValue] = useState(current ? current.toLocaleString('ko-KR') : '')
  const trimmed = value.trim()
  const amount = trimmed === '0' ? 0 : parseAmountInput(value)
  const valid = trimmed === '' || amount !== null
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function save() {
    setBusy(true)
    setError(null)
    try {
      await onSave(trimmed === '' ? null : amount)
    } catch {
      setError('저장하지 못했어요. 다시 시도해 주세요.')
      setBusy(false)
    }
  }
  return (
    <div className="fixed inset-0 z-20 flex items-end justify-center bg-ink/40 pt-[env(safe-area-inset-top)]" onClick={onClose}>
      <div role="dialog" aria-label={`${category.name} 예산`} className="w-full max-w-xl rounded-t-[32px] bg-white p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))]" onClick={(e) => e.stopPropagation()}>
        <h2 className="mb-3 font-bold">{category.icon} {category.name} 월 예산</h2>
        <input
          aria-label="예산 금액"
          inputMode="numeric"
          className="w-full rounded-2xl bg-cream px-4 py-3 font-bold tabular-nums outline-none text-right text-xl"
          placeholder="예: 300,000"
          value={value}
          onChange={(e) => setValue(e.target.value)}
        />
        <p className="mt-1 text-xs text-muted">비우고 저장하면 이 카테고리 예산이 삭제돼요.</p>
        {error && <p role="alert" className="mt-2 text-sm text-danger">{error}</p>}
        <div className="mt-4 flex gap-2">
          <Button variant="ghost" onClick={onClose}>취소</Button>
          <Button className="flex-1" disabled={!valid || busy} onClick={save}>저장</Button>
        </div>
      </div>
    </div>
  )
}
