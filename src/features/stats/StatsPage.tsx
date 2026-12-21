import { LoadingBar } from '../../components/Loading'
import { useState } from 'react'
import { FileSpreadsheet } from 'lucide-react'
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useTransactionsBetween } from '../../data/transactions'
import { useCategories } from '../../data/categories'
import { useCards } from '../../data/cards'
import { useHousehold } from '../../app/HouseholdContext'
import { useMonthParam } from '../../app/useMonthParam'
import { currentYearMonth, lastMonths, shiftMonth, toYearMonth } from '../../lib/month'
import { categoryCompare } from '../../lib/compare'
import { formatKRW } from '../../lib/money'
import { categoryShare, memberSpend, monthlyTrend, paymentMethodShare } from '../../lib/stats'
import MonthPicker from '../../components/MonthPicker'
import { Button, Card, Page, SectionTitle } from '../../components/ui'
import { AppUpdateNeeded, exportStatsExcel } from './exportExcel'
import { isNativeApp } from '../../native/moaBridge'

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
  const { householdId, householdName, members } = useHousehold()
  const { data: txs = [], isLoading } = useTransactionsBetween(months[0], ym)
  const { data: categories = [] } = useCategories()
  const { data: cards = [] } = useCards()

  const trend = monthlyTrend(txs, months).map((r) => ({ ...r, label: monthLabel(r.ym) }))
  const thisMonth = txs.filter((t) => toYearMonth(t.occurred_at) === ym)
  const shares = categoryShare(thisMonth, categories)
  const byMember = memberSpend(thisMonth, members)
  const byPayment = paymentMethodShare(thisMonth, cards)
  const prevYm = shiftMonth(ym, -1)
  const changes = categoryCompare(thisMonth, txs.filter((t) => toYearMonth(t.occurred_at) === prevYm), categories, ym).slice(0, 5)
  const toDate = ym === currentYearMonth()
  const [exporting, setExporting] = useState(false)
  const [exportMsg, setExportMsg] = useState<{ text: string; error: boolean } | null>(null)

  async function downloadExcel() {
    setExporting(true)
    setExportMsg(null)
    try {
      await exportStatsExcel({ householdId, householdName, ym, categories, members, cards })
      if (!isNativeApp()) setExportMsg({ text: '다운로드 폴더에 저장했어요', error: false })
    } catch (e) {
      setExportMsg({
        text: e instanceof AppUpdateNeeded
          ? '앱을 새 버전(0.3.2 이상)으로 업데이트하면 받을 수 있어요. 지금은 웹 브라우저에서 받아 주세요.'
          : '엑셀 파일을 만들지 못했어요. 네트워크를 확인하고 다시 시도해 주세요.',
        error: true,
      })
    } finally {
      setExporting(false)
    }
  }

  return (
    <Page title="통계" action={<MonthPicker value={ym} onChange={setYm} />}>
      {isLoading && <LoadingBar />}

      <Button variant="ghost" className="mb-3 flex w-full items-center justify-center gap-2" disabled={exporting} onClick={downloadExcel}>
        <FileSpreadsheet size={20} aria-hidden />
        {exporting ? '엑셀 만드는 중…' : `${monthLabel(ym)} 통계 엑셀로 받기`}
      </Button>
      {exportMsg && (
        <p role={exportMsg.error ? 'alert' : 'status'} className={`-mt-1 mb-3 px-1 text-sm ${exportMsg.error ? 'text-danger' : 'text-muted'}`}>{exportMsg.text}</p>
      )}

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

      {changes.length > 0 && (
        <Card className="mb-3">
          <SectionTitle>{toDate ? '지난달 이맘때와 비교' : '지난달과 비교'}</SectionTitle>
          <ul aria-label="지난달과 비교" className="space-y-2.5">
            {changes.map((c) => (
              <li key={c.categoryId ?? 'none'} className="flex items-center justify-between gap-2 text-sm">
                <span className="min-w-0">
                  <span className="block truncate font-medium">{c.name}</span>
                  <span className="block text-xs tabular-nums text-muted">지난달 {formatKRW(c.previous)} → {formatKRW(c.current)}</span>
                </span>
                <span className={`whitespace-nowrap font-bold tabular-nums ${c.diff > 0 ? 'text-[#B7701F]' : 'text-[#2F855A]'}`}>
                  {c.diff > 0 ? '+' : '-'}{formatKRW(Math.abs(c.diff))}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      )}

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
