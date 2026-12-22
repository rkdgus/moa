import { useMemo, useState } from 'react'
import { buildCalendar, heatLevel, type CalendarDay } from '../../lib/calendar'
import { toKstDate, type YearMonth } from '../../lib/month'
import { formatKRW } from '../../lib/money'
import type { Category, Member, Transaction } from '../../lib/types'
import { Card } from '../../components/ui'
import TransactionRow from './TransactionRow'

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토']

/** 진하기 0~4: 흰색 → 살구 → 주황 → 잉크 */
const HEAT = ['bg-white', 'bg-[#FFF0DC]', 'bg-peach', 'bg-ring', 'bg-ink text-cream']

/** 12500 → "1.3만", 4500 → "5천", 800 → "800" */
export function shortWon(n: number): string {
  if (n >= 10000) return `${Math.round(n / 1000) / 10}만`
  if (n >= 1000) return `${Math.round(n / 1000)}천`
  return String(n)
}

function dayName(c: CalendarDay): string {
  const [, m] = c.date.split('-').map(Number)
  const parts = [`${m}월 ${c.day}일`]
  if (c.spent > 0) parts.push(`지출 ${formatKRW(c.spent)}`)
  if (c.income > 0) parts.push(`수입 ${formatKRW(c.income)}`)
  if (c.spent === 0 && c.income === 0) parts.push('무지출')
  return parts.join(' ')
}

export default function CalendarView({
  ym, txs, catById, members, payLabel, onEdit,
}: {
  ym: YearMonth
  txs: Transaction[]
  catById: Map<string, Category>
  members: Member[]
  payLabel: (t: Transaction) => string | null
  onEdit: (t: Transaction) => void
}) {
  const cal = useMemo(() => buildCalendar(ym, txs), [ym, txs])
  const today = toKstDate(new Date().toISOString())
  const days = cal.cells.filter((c): c is CalendarDay => c !== null)
  const fallback = days.find((c) => c.date === today) ?? [...days].reverse().find((c) => !c.future) ?? days[0]
  const [picked, setPicked] = useState<string | null>(null)
  const sel = days.find((c) => c.date === picked) ?? fallback
  const items = txs.filter((t) => toKstDate(t.occurred_at) === sel.date)
  const [, m] = ym.split('-').map(Number)

  return (
    <>
      <div className="mb-3 grid grid-cols-3 gap-2">
        <div className="rounded-[20px] bg-white px-3 py-2.5">
          <p className="text-xs font-medium text-muted">쓴 돈</p>
          <p className="truncate text-[15px] font-bold tabular-nums">{formatKRW(cal.spent)}</p>
        </div>
        <div className="rounded-[20px] bg-white px-3 py-2.5">
          <p className="text-xs font-medium text-muted">들어온 돈</p>
          <p className="truncate text-[15px] font-bold tabular-nums text-income">{formatKRW(cal.income)}</p>
        </div>
        <div className="rounded-[20px] bg-mint px-3 py-2.5">
          <p className="text-xs font-medium text-[#3F6B4E]">무지출한 날</p>
          <p className="text-[15px] font-bold tabular-nums text-[#166534]">{cal.zeroDays}일</p>
        </div>
      </div>

      <Card className="mb-3 px-3 py-3">
        <div className="mb-1.5 grid grid-cols-7 text-center text-xs font-semibold text-muted" aria-hidden="true">
          {WEEKDAYS.map((w, i) => <span key={w} className={i === 0 ? 'text-danger' : i === 6 ? 'text-income' : ''}>{w}</span>)}
        </div>
        <div className="grid grid-cols-7 gap-1">
          {cal.cells.map((c, i) => {
            if (!c) return <div key={`b${i}`} />
            if (c.future) {
              return <div key={c.date} className="flex h-[52px] items-start justify-center pt-1.5 text-[13px] text-muted/70">{c.day}</div>
            }
            const lvl = heatLevel(c.spent)
            const zero = c.spent === 0
            const selected = c.date === sel.date
            return (
              <button
                key={c.date}
                type="button"
                aria-label={dayName(c)}
                aria-pressed={selected}
                onClick={() => setPicked(c.date)}
                className={`relative flex h-[52px] min-w-0 flex-col items-center justify-start gap-0.5 rounded-[14px] pt-1.5 ${zero ? 'bg-mint/60' : HEAT[lvl]} ${selected ? 'ring-2 ring-ink ring-offset-1' : ''}`}
              >
                <span className={`text-[13px] font-semibold leading-4 ${c.date === today && !selected ? 'underline decoration-2 underline-offset-2' : ''}`}>{c.day}</span>
                <span className={`text-[10.5px] font-semibold leading-3 tabular-nums ${zero ? 'text-[#166534]' : lvl === 4 ? 'text-cream' : 'text-ink/80'}`}>
                  {zero ? '무지출' : shortWon(c.spent)}
                </span>
                {c.income > 0 && <span className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-income" aria-hidden="true" />}
              </button>
            )
          })}
        </div>
        <div className="mt-2.5 flex items-center justify-between px-1 text-[11px] font-medium text-muted" aria-hidden="true">
          <span className="flex items-center gap-1">
            적게
            {HEAT.slice(1).map((h) => <span key={h} className={`h-2.5 w-2.5 rounded-[3px] ${h}`} />)}
            많이
          </span>
          <span className="flex items-center gap-1"><span className="h-1.5 w-1.5 rounded-full bg-income" />수입 있는 날</span>
        </div>
      </Card>

      <Card className="mb-3 py-3">
        <h2 className="flex items-baseline justify-between pb-1">
          <span className="text-[15px] font-bold">{m}월 {sel.day}일 {WEEKDAYS[new Date(`${sel.date}T00:00:00Z`).getUTCDay()]}요일</span>
          <span className="text-[17px] font-extrabold tabular-nums">{sel.spent > 0 ? `-${formatKRW(sel.spent)}` : ''}</span>
        </h2>
        {items.length === 0 && <p className="py-3 text-sm font-semibold text-[#166534]">이날은 쓴 돈이 없어요</p>}
        <ul aria-label={`${m}월 ${sel.day}일 내역`}>
          {items.map((t) => (
            <TransactionRow key={t.id} t={t} category={t.category_id ? catById.get(t.category_id) : undefined} members={members} payLabel={payLabel(t)} onClick={() => onEdit(t)} />
          ))}
        </ul>
      </Card>
    </>
  )
}
