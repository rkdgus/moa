import { useLayoutEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronRight } from 'lucide-react'
import { useTransactions } from '../../data/transactions'
import { useCategories } from '../../data/categories'
import { useBudgets } from '../../data/budgets'
import { useCards } from '../../data/cards'
import { useHousehold } from '../../app/HouseholdContext'
import { useMonthParam } from '../../app/useMonthParam'
import { summarizeBudgets } from '../../lib/budget'
import { cardGoalProgress, paymentMethodShare, paymentLabel } from '../../lib/stats'
import { formatKRW } from '../../lib/money'
import { monthCompare } from '../../lib/compare'
import { shiftMonth } from '../../lib/month'
import MonthPicker from '../../components/MonthPicker'
import ProgressBar from '../../components/ProgressBar'
import { Card, Page, SectionTitle, Tile } from '../../components/ui'
import TransactionRow from '../transactions/TransactionRow'
import AddTransactionSheet from '../transactions/AddTransactionSheet'
import type { Transaction } from '../../lib/types'

/**
 * 타일 안 금액: 한 줄 유지. 실제로 그려진 폭을 재서 타일보다 넓으면 그만큼 글자를 줄인다
 * (폰마다 화면 폭과 글자 크기 설정이 달라 글자 수만으로는 넘칠 수 있다)
 */
function Amount({ value, big }: { value: string; big?: boolean }) {
  const ref = useRef<HTMLParagraphElement>(null)
  const max = big ? 28 : 18
  const min = big ? 14 : 12
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const fit = () => {
      el.style.fontSize = `${max}px`
      const avail = el.clientWidth
      const need = el.scrollWidth
      if (avail > 0 && need > avail) el.style.fontSize = `${Math.max(min, Math.floor((max * avail) / need * 10) / 10 - 0.5)}px`
    }
    fit()
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(fit)
    if (el.parentElement) ro?.observe(el.parentElement)
    // 글꼴이 늦게 내려오면 폭이 바뀌므로 다시 잰다
    document.fonts?.ready.then(fit).catch(() => {})
    return () => ro?.disconnect()
  }, [value, max, min])
  return <p ref={ref} data-amount style={{ fontSize: max }} className="whitespace-nowrap font-extrabold tabular-nums tracking-tight">{value}</p>
}

function Ring({ ratio }: { ratio: number }) {
  const r = 22
  const c = 2 * Math.PI * r
  const shown = Math.min(1, Math.max(0, ratio))
  return (
    <svg width="52" height="52" viewBox="0 0 56 56" aria-hidden className="shrink-0 -rotate-90">
      <circle cx="28" cy="28" r={r} fill="none" stroke="rgba(250,246,240,0.15)" strokeWidth="7" />
      <circle cx="28" cy="28" r={r} fill="none" stroke={ratio > 1 ? '#FFE1E6' : '#F6B26B'} strokeWidth="7" strokeLinecap="round"
        strokeDasharray={`${shown * c} ${c}`} />
    </svg>
  )
}

const BAR_COLORS = ['#F6B26B', '#8EC5F0', '#8FD3A8', '#B9A4F0', '#F5A3B5']

export default function HomePage() {
  const [ym, setYm] = useMonthParam()
  const { householdName, members } = useHousehold()
  const { data: txs = [] } = useTransactions(ym)
  const { data: prevTxs = [] } = useTransactions(shiftMonth(ym, -1))
  const { data: categories = [] } = useCategories()
  const { data: budgets = [] } = useBudgets(ym)
  const { data: cards = [] } = useCards()
  const [editing, setEditing] = useState<Transaction | null>(null)

  const sum = (type: 'income' | 'expense') => txs.reduce((s, t) => (t.type === type && t.amount !== null ? s + t.amount : s), 0)
  const income = sum('income')
  const expense = sum('expense')
  const balance = income - expense
  const pending = txs.filter((t) => t.status === 'pending').length
  const rows = summarizeBudgets(budgets, txs, categories)
  const top = rows
    .filter((r) => r.budget !== null && r.progress.ratio !== null)
    .sort((a, b) => (b.progress.ratio ?? 0) - (a.progress.ratio ?? 0))[0]
  const warnings = rows
    .filter((r) => r.progress.level === 'warn' || r.progress.level === 'over')
    .sort((a, b) => (b.progress.ratio ?? Infinity) - (a.progress.ratio ?? Infinity))
    .slice(0, 3)
  const catById = new Map(categories.map((c) => [c.id, c]))

  const vsLast = monthCompare(txs, prevTxs, ym)
  const share = paymentMethodShare(txs, cards)
  const goals = cardGoalProgress(txs, cards)
  const payRows = share.length > 5
    ? [...share.slice(0, 4), share.slice(4).reduce((a, r) => ({ ...a, amount: a.amount + r.amount, ratio: a.ratio + r.ratio }), { key: 'etc', label: '기타', amount: 0, ratio: 0 })]
    : share
  const month = Number(ym.slice(5, 7))

  return (
    <Page eyebrow={householdName} title={`${month}월`} action={<MonthPicker value={ym} onChange={setYm} />}>
      <div className="mb-3 grid grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] gap-3">
        <Tile tone="ink" className="row-span-2 flex min-w-0 flex-col justify-between overflow-hidden">
          <div aria-label="지출">
            <p className="text-sm font-medium opacity-70">이번 달 쓴 돈</p>
            <Amount value={formatKRW(expense)} big />
          </div>
          {top ? (
            <div className="mt-4 flex items-center gap-3">
              <Ring ratio={top.progress.ratio ?? 0} />
              <div className="min-w-0 text-xs">
                <p className="truncate font-semibold">{top.category.name} 예산</p>
                <p className="truncate tabular-nums opacity-70">{formatKRW(top.spent)}</p>
                <p className="truncate tabular-nums opacity-70">/ {formatKRW(top.budget ?? 0)}</p>
              </div>
            </div>
          ) : (
            <Link to={`/budgets?ym=${ym}`} className="mt-4 inline-flex items-center text-sm font-semibold text-peach">
              예산을 정해 보세요 <ChevronRight size={16} aria-hidden />
            </Link>
          )}
        </Tile>

        {pending > 0 ? (
          <Link to={`/transactions?ym=${ym}&status=pending`} aria-label={`확인 필요 ${pending}건`} className="block">
            <Tile tone="peach" className="h-full">
              <p className="text-sm font-medium">확인할 결제</p>
              <p className="flex items-center text-lg font-extrabold">{pending}건 <ChevronRight size={18} aria-hidden /></p>
            </Tile>
          </Link>
        ) : (
          <Tile tone="peach">
            <p className="text-sm font-medium">확인할 결제</p>
            <p className="text-lg font-extrabold">없음</p>
          </Tile>
        )}

        <Tile tone="sky">
          <div aria-label="수입">
            <p className="text-sm font-medium">수입</p>
            <Amount value={formatKRW(income)} />
          </div>
          <p aria-label="잔액" className="whitespace-nowrap text-xs font-medium text-ink/70 tabular-nums">
            잔액 {balance < 0 ? '-' : ''}{formatKRW(Math.abs(balance))}
          </p>
        </Tile>
      </div>

      {vsLast && (
        <p className={`mb-3 rounded-2xl px-4 py-3 text-sm font-semibold ${vsLast.diff > 0 ? 'bg-[#FFF1DC] text-[#8A4B0F]' : 'bg-mint text-ink'}`}>
          {vsLast.toDate ? '지난달 이맘때' : '지난달'}
          {vsLast.diff === 0 ? '와 같아요' : `보다 ${formatKRW(Math.abs(vsLast.diff))} ${vsLast.diff > 0 ? '더' : '덜'} 썼어요`}
        </p>
      )}
      {warnings.length > 0 && (
        <Card className="mb-3">
          <SectionTitle>예산 경고</SectionTitle>
          <ul aria-label="예산 경고" className="space-y-3">
            {warnings.map((r) => (
              <li key={r.category.id}>
                <div className="mb-1 flex justify-between text-sm">
                  <span className="font-medium">{r.category.icon} {r.category.name}</span>
                  <span className={`font-semibold ${r.progress.level === 'over' ? 'text-danger' : 'text-[#B7701F]'}`}>
                    {r.progress.level === 'over' ? `${formatKRW(-(r.progress.remaining ?? 0))} 초과` : `${Math.round((r.progress.ratio ?? 0) * 100)}% 사용`}
                  </span>
                </div>
                <ProgressBar ratio={r.progress.ratio} level={r.progress.level} label={`${r.category.name} 예산`} />
              </li>
            ))}
          </ul>
        </Card>
      )}

      {payRows.length > 0 && (
        <Card className="mb-3">
          <SectionTitle>결제수단별</SectionTitle>
          <ul aria-label="결제수단별" className="space-y-3">
            {payRows.map((r, i) => {
              // 실적 목표가 있는 카드는 비율 막대 대신 실적 막대를 보여 준다
              const g = goals.find((x) => r.key === `card:${x.cardId}`)
              const pct = g ? Math.min(100, Math.round(g.ratio * 100)) : 0
              const done = !!g && g.remaining === 0
              return (
                <li key={r.key}>
                  <div className="mb-1 flex justify-between gap-2 text-sm">
                    <span className="truncate font-medium">{r.label}</span>
                    <span className="whitespace-nowrap font-bold tabular-nums">{formatKRW(r.amount)}</span>
                  </div>
                  {g ? (
                    <>
                      <div role="progressbar" aria-label={`${g.label} 실적`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} className="h-2 overflow-hidden rounded-full bg-cream">
                        <div className={`h-full rounded-full ${done ? 'bg-[#6CC195]' : 'bg-ring'}`} style={{ width: `${pct}%` }} />
                      </div>
                      <p className="mt-1 flex justify-between gap-2 text-xs tabular-nums text-muted">
                        <span>실적 {formatKRW(g.goal)} 중 {Math.round(g.ratio * 100)}%</span>
                        <span className={`font-semibold ${done ? 'text-[#2F855A]' : ''}`}>{done ? '달성 ✓' : `${formatKRW(g.remaining)} 남음`}</span>
                      </p>
                    </>
                  ) : (
                    <div className="h-2 overflow-hidden rounded-full bg-cream">
                      <div className="h-full rounded-full" style={{ width: `${Math.round(r.ratio * 100)}%`, background: BAR_COLORS[i % BAR_COLORS.length] }} />
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
        </Card>
      )}


      <Card>
        <SectionTitle action={<Link to={`/transactions?ym=${ym}`} className="text-sm font-semibold text-muted">전체 보기</Link>}>최근 내역</SectionTitle>
        {txs.length === 0 ? (
          <p className="py-8 text-center text-muted">아직 내역이 없어요. ＋ 기록 버튼으로 남겨 보세요.</p>
        ) : (
          <ul>
            {txs.slice(0, 5).map((t) => (
              <TransactionRow key={t.id} t={t} category={t.category_id ? catById.get(t.category_id) : undefined} members={members}
                payLabel={t.type === 'expense' ? paymentLabel(t, cards) : null} onClick={() => setEditing(t)} />
            ))}
          </ul>
        )}
      </Card>

      {editing && <AddTransactionSheet initial={editing} onClose={() => setEditing(null)} />}
    </Page>
  )
}
