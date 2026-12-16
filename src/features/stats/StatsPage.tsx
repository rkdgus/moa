import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useTransactionsBetween } from '../../data/transactions'
import { useCategories } from '../../data/categories'
import { useCards } from '../../data/cards'
import { useHousehold } from '../../app/HouseholdContext'
import { useMonthParam } from '../../app/useMonthParam'
import { lastMonths, toYearMonth } from '../../lib/month'
import { formatKRW } from '../../lib/money'
import { categoryShare, memberSpend, monthlyTrend, paymentMethodShare } from '../../lib/stats'
import MonthPicker from '../../components/MonthPicker'
import { Card, Page, SectionTitle } from '../../components/ui'

// C형 팔레트: 수입 파랑, 지출 진한 갈색. 막대 목록은 파스텔보다 진한 톤을 돌려 쓴다(밝은 바탕 대비).
const INCOME = '#1D4ED8'
const EXPENSE = '#2B2118'
const BAR_COLORS = ['#F6B26B', '#7DB8E8', '#7CC69A', '#A792EA', '#EE8FA6', '#2B2118']
const TREND_MONTHS = 6

const shortWon = (v: number) => (v >= 10000 ? `${Math.round(v / 10000).toLocaleString('ko-KR')}만` : v.toLocaleString('ko-KR'))
const monthLabel = (ym: string) => `${Number(ym.slice(5))}월`

function BarList({ rows, label }: { rows: Array<{ key: string; name: string; amount: number; sub?: string }>; label: string }) {
  const max = Math.max(1, ...rows.map((r) => r.amount))
  if (rows.length === 0) return <p className="py-4 text-center text-sm text-muted">지출이 없어요</p>
  return (
    <ul aria-label={label} className="space-y-3">
      {rows.map((r, i) => (
        <li key={r.key}>
          <div className="mb-1 flex justify-between gap-2 text-sm">
            <span className="truncate font-medium">{r.name}{r.sub && <span className="ml-1 text-muted">{r.sub}</span>}</span>
            <span className="whitespace-nowrap font-bold tabular-nums">{formatKRW(r.amount)}</span>
          </div>
          <div className="h-2 rounded-full bg-cream">
            <div className="h-2 rounded-full" style={{ width: `${(r.amount / max) * 100}%`, background: BAR_COLORS[i % BAR_COLORS.length] }} />
          </div>
        </li>
      ))}
    </ul>
  )
}

export default function StatsPage() {
  const [ym, setYm] = useMonthParam()
  const months = lastMonths(ym, TREND_MONTHS)
  const { members } = useHousehold()
  const { data: txs = [], isLoading } = useTransactionsBetween(months[0], ym)
  const { data: categories = [] } = useCategories()
  const { data: cards = [] } = useCards()

  const trend = monthlyTrend(txs, months).map((r) => ({ ...r, label: monthLabel(r.ym) }))
  const thisMonth = txs.filter((t) => toYearMonth(t.occurred_at) === ym)
  const shares = categoryShare(thisMonth, categories)
  const byMember = memberSpend(thisMonth, members)
  const byPayment = paymentMethodShare(thisMonth, cards)

  return (
    <Page title="통계" action={<MonthPicker value={ym} onChange={setYm} />}>
      {isLoading && <p className="text-muted">불러오는 중…</p>}

      <Card className="mb-3">
        <SectionTitle>최근 {TREND_MONTHS}개월 수입·지출</SectionTitle>
        <div className="h-56">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={trend} barGap={2} margin={{ top: 8, right: 0, left: -12, bottom: 0 }}>
              <CartesianGrid vertical={false} stroke="#F0E8DC" />
              <XAxis dataKey="label" tickLine={false} axisLine={false} fontSize={12} />
              <YAxis tickFormatter={shortWon} tickLine={false} axisLine={false} fontSize={11} width={48} />
              <Tooltip formatter={(v) => formatKRW(Number(v))} cursor={{ fill: 'rgba(0,0,0,0.04)' }} />
              <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />
              <Bar dataKey="income" name="수입" fill={INCOME} radius={[6, 6, 0, 0]} maxBarSize={18} />
              <Bar dataKey="expense" name="지출" fill={EXPENSE} radius={[6, 6, 0, 0]} maxBarSize={18} />
            </BarChart>
          </ResponsiveContainer>
        </div>
        <details className="mt-2 text-sm">
          <summary className="cursor-pointer text-muted">표로 보기</summary>
          <table className="mt-2 w-full tabular-nums">
            <thead><tr className="text-muted"><th className="text-left">월</th><th className="text-right">수입</th><th className="text-right">지출</th></tr></thead>
            <tbody>
              {trend.map((r) => (
                <tr key={r.ym}><td>{r.ym}</td><td className="text-right">{formatKRW(r.income)}</td><td className="text-right">{formatKRW(r.expense)}</td></tr>
              ))}
            </tbody>
          </table>
        </details>
      </Card>

      <Card className="mb-3">
        <SectionTitle>{monthLabel(ym)} 카테고리별 지출</SectionTitle>
        <BarList
          label="카테고리별 지출"
          rows={shares.map((s) => ({ key: s.categoryId ?? 'none', name: s.name, amount: s.amount, sub: `${Math.round(s.ratio * 100)}%` }))}
        />
      </Card>

      <Card className="mb-3">
        <SectionTitle>{monthLabel(ym)} 결제수단별</SectionTitle>
        <BarList
          label="결제수단별 지출"
          rows={byPayment.map((r) => ({ key: r.key, name: r.label, amount: r.amount, sub: `${Math.round(r.ratio * 100)}%` }))}
        />
      </Card>

      <Card>
        <SectionTitle>{monthLabel(ym)} 가족별 지출</SectionTitle>
        <BarList label="가족별 지출" rows={byMember.filter((m) => m.amount > 0).map((m) => ({ key: m.userId, name: m.name, amount: m.amount }))} />
      </Card>
    </Page>
  )
}
