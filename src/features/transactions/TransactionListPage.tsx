import { LoadingBar } from '../../components/Loading'
import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useTransactions } from '../../data/transactions'
import { useCategories } from '../../data/categories'
import { useCards } from '../../data/cards'
import { paymentLabel } from '../../lib/stats'
import { useHousehold } from '../../app/HouseholdContext'
import { useMonthParam } from '../../app/useMonthParam'
import { toKstDate } from '../../lib/month'
import { formatKRW } from '../../lib/money'
import type { Transaction } from '../../lib/types'
import MonthPicker from '../../components/MonthPicker'
import { Card, Page } from '../../components/ui'
import TransactionRow from './TransactionRow'
import AddTransactionSheet from './AddTransactionSheet'
import CalendarView from './CalendarView'

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토']

function dayLabel(date: string) {
  const d = new Date(`${date}T00:00:00Z`)
  return `${d.getUTCMonth() + 1}월 ${d.getUTCDate()}일 (${WEEKDAYS[d.getUTCDay()]})`
}

export default function TransactionListPage() {
  const [ym, setYm] = useMonthParam()
  const [params, setParams] = useSearchParams()
  const { members } = useHousehold()
  const { data: txs = [], isLoading } = useTransactions(ym)
  const { data: categories = [] } = useCategories()
  const { data: cards = [] } = useCards()
  const [categoryFilter, setCategoryFilter] = useState('')
  const [memberFilter, setMemberFilter] = useState('')
  const [editing, setEditing] = useState<Transaction | null>(null)
  const statusFilter = params.get('status') === 'pending' ? 'pending' : ''

  const calendar = params.get('view') === 'calendar'

  const filtered = useMemo(() => txs.filter(
      (t) =>
        (!categoryFilter || (categoryFilter === 'none' ? t.category_id === null : t.category_id === categoryFilter)) &&
        (!memberFilter || t.author_id === memberFilter) &&
        (!statusFilter || t.status === statusFilter),
  ), [txs, categoryFilter, memberFilter, statusFilter])

  const groups = useMemo(() => {
    const map = new Map<string, Transaction[]>()
    for (const t of filtered) {
      const day = toKstDate(t.occurred_at)
      map.set(day, [...(map.get(day) ?? []), t])
    }
    return [...map.entries()].sort(([a], [b]) => b.localeCompare(a))
  }, [filtered])

  const catById = new Map(categories.map((c) => [c.id, c]))

  return (
    <Page title="내역" action={<MonthPicker value={ym} onChange={setYm} />}>
      <div role="tablist" aria-label="보기" className="mb-3 grid grid-cols-2 rounded-full bg-white p-1 text-sm font-semibold">
        {(['목록', '달력'] as const).map((label) => {
          const on = (label === '달력') === calendar
          return (
            <button key={label} type="button" role="tab" aria-selected={on}
              className={`rounded-full py-2 ${on ? 'bg-ink text-cream' : 'text-muted'}`}
              onClick={() => setParams((p) => { if (label === '달력') p.set('view', 'calendar'); else p.delete('view'); return p }, { replace: true })}>
              {label}
            </button>
          )
        })}
      </div>
      <div className="mb-3 flex flex-wrap gap-2 text-sm">
        <select aria-label="카테고리" className="rounded-full bg-white px-3 py-2 font-medium" value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)}>
          <option value="">전체 카테고리</option>
          {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          <option value="none">미분류</option>
        </select>
        <select aria-label="멤버" className="rounded-full bg-white px-3 py-2 font-medium" value={memberFilter} onChange={(e) => setMemberFilter(e.target.value)}>
          <option value="">가족 전체</option>
          {members.map((m) => <option key={m.user_id} value={m.user_id}>{m.display_name}</option>)}
        </select>
        <button
          type="button"
          aria-pressed={!!statusFilter}
          className={`rounded-full px-3 py-2 font-medium ${statusFilter ? 'bg-ink text-cream' : 'bg-white'}`}
          onClick={() => setParams((p) => { if (statusFilter) p.delete('status'); else p.set('status', 'pending'); return p }, { replace: true })}
        >
          확인 필요만
        </button>
      </div>

      {isLoading && <LoadingBar />}
      {!isLoading && calendar && (
        <CalendarView ym={ym} txs={filtered} catById={catById} members={members}
          payLabel={(t) => (t.type === 'expense' ? paymentLabel(t, cards) : null)} onEdit={setEditing} />
      )}
      {!isLoading && !calendar && groups.length === 0 && <p className="py-10 text-center text-muted">내역이 없어요</p>}

      {!calendar && groups.map(([day, items]) => {
        const net = items.reduce((s, t) => (t.amount === null ? s : s + (t.type === 'expense' ? -t.amount : t.amount)), 0)
        return (
          <Card key={day} className="mb-3 py-3">
            <h2 className="flex justify-between pb-1 text-sm font-semibold text-muted">
              <span>{dayLabel(day)}</span>
              <span>{net < 0 ? '-' : '+'}{formatKRW(Math.abs(net))}</span>
            </h2>
            <ul aria-label={dayLabel(day)}>
              {items.map((t) => (
                <TransactionRow key={t.id} t={t} category={t.category_id ? catById.get(t.category_id) : undefined} members={members} payLabel={t.type === 'expense' ? paymentLabel(t, cards) : null} onClick={() => setEditing(t)} />
              ))}
            </ul>
          </Card>
        )
      })}

      {editing && <AddTransactionSheet initial={editing} onClose={() => setEditing(null)} />}
    </Page>
  )
}
