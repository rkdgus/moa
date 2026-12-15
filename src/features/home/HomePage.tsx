import { Link } from 'react-router-dom'
import { useTransactions } from '../../data/transactions'
import { useCategories } from '../../data/categories'
import { useBudgets } from '../../data/budgets'
import { useHousehold } from '../../app/HouseholdContext'
import { useMonthParam } from '../../app/useMonthParam'
import { summarizeBudgets } from '../../lib/budget'
import { formatKRW } from '../../lib/money'
import MonthPicker from '../../components/MonthPicker'
import ProgressBar from '../../components/ProgressBar'
import { Page } from '../../components/ui'
import TransactionRow from '../transactions/TransactionRow'

export default function HomePage() {
  const [ym, setYm] = useMonthParam()
  const { householdName, members } = useHousehold()
  const { data: txs = [] } = useTransactions(ym)
  const { data: categories = [] } = useCategories()
  const { data: budgets = [] } = useBudgets(ym)

  const sum = (type: 'income' | 'expense') => txs.reduce((s, t) => (t.type === type && t.amount !== null ? s + t.amount : s), 0)
  const income = sum('income')
  const expense = sum('expense')
  const balance = income - expense
  const pending = txs.filter((t) => t.status === 'pending').length
  const warnings = summarizeBudgets(budgets, txs, categories)
    .filter((r) => r.progress.level === 'warn' || r.progress.level === 'over')
    .sort((a, b) => (b.progress.ratio ?? Infinity) - (a.progress.ratio ?? Infinity))
    .slice(0, 3)
  const catById = new Map(categories.map((c) => [c.id, c]))

  return (
    <Page title={householdName} action={<MonthPicker value={ym} onChange={setYm} />}>
      <section className="mb-4 grid grid-cols-3 gap-2 rounded-2xl bg-teal-700 p-4 text-white">
        <div aria-label="수입"><p className="text-xs opacity-80">수입</p><p className="font-bold tabular-nums">{formatKRW(income)}</p></div>
        <div aria-label="지출"><p className="text-xs opacity-80">지출</p><p className="font-bold tabular-nums">{formatKRW(expense)}</p></div>
        <div aria-label="잔액"><p className="text-xs opacity-80">잔액</p><p className="font-bold tabular-nums">{balance < 0 ? '-' : ''}{formatKRW(Math.abs(balance))}</p></div>
      </section>

      {pending > 0 && (
        <Link to={`/transactions?ym=${ym}&status=pending`} className="mb-4 block rounded-xl bg-amber-50 p-3 text-amber-900">
          ⚠️ 확인 필요 {pending}건 — 눌러서 확인하기
        </Link>
      )}

      {warnings.length > 0 && (
        <section className="mb-6">
          <h2 className="mb-2 font-semibold">예산 경고</h2>
          <ul aria-label="예산 경고" className="space-y-3">
            {warnings.map((r) => (
              <li key={r.category.id}>
                <div className="mb-1 flex justify-between text-sm">
                  <span>{r.category.icon} {r.category.name}</span>
                  <span className={r.progress.level === 'over' ? 'text-red-600' : 'text-amber-600'}>
                    {r.progress.level === 'over' ? `${formatKRW(-(r.progress.remaining ?? 0))} 초과` : `${Math.round((r.progress.ratio ?? 0) * 100)}% 사용`}
                  </span>
                </div>
                <ProgressBar ratio={r.progress.ratio} level={r.progress.level} label={`${r.category.name} 예산`} />
              </li>
            ))}
          </ul>
        </section>
      )}

      <section>
        <div className="mb-1 flex items-center justify-between">
          <h2 className="font-semibold">최근 내역</h2>
          <Link to={`/transactions?ym=${ym}`} className="text-sm text-teal-700">전체 보기</Link>
        </div>
        {txs.length === 0 ? (
          <p className="py-8 text-center text-gray-400">아직 내역이 없어요. + 버튼으로 기록해 보세요.</p>
        ) : (
          <ul className="divide-y divide-gray-100">
            {txs.slice(0, 5).map((t) => (
              <TransactionRow key={t.id} t={t} category={t.category_id ? catById.get(t.category_id) : undefined} members={members} />
            ))}
          </ul>
        )}
      </section>
    </Page>
  )
}
