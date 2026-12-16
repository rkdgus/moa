import { shiftMonth, toKstDate, toYearMonth, lastMonths, type YearMonth } from './month'
import { paymentKey } from './stats'
import type { Budget, Card, Category, Member, Transaction } from './types'
import type { Cell, CellStyle, Chart, Sheet } from './xlsx'

/** 통계 엑셀 내려받기: 시트 구성 (계산만, 파일 만들기는 xlsx.ts) */

export interface ReportInput {
  ym: YearMonth
  householdName: string
  /** 오늘 KST 날짜 "2026-12-16" (이번 달 하루 평균 계산용) */
  today: string
  /** ym까지 최근 12개월 내역 (취소된 내역 제외) */
  txs: Transaction[]
  categories: Category[]
  members: Member[]
  cards: Card[]
  /** ym 달 예산 */
  budgets: Budget[]
}

export const TREND_MONTHS = 12
export const statsFileName = (ym: YearMonth) => `moa-stats-${ym}.xlsx`

const PALETTE = ['F6B26B', '5B9BD5', '7CC69A', 'A792EA', 'EE8FA6', 'C9A27E', '5FB3B3', 'B8ABA0']
const INCOME_COLOR = '2F6FD6'
const EXPENSE_COLOR = 'E8913A'
const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토']

const c = (v: string | number | null, s: CellStyle): Cell => ({ v, s })
const head = (...names: string[]) => names.map((n) => c(n, 'header'))
const money = (v: number | null) => c(v, 'money')
const count = (v: number) => c(v, 'count')
const pct = (v: number | null) => c(v, 'pct')
const monthLabel = (ym: YearMonth) => `${Number(ym.slice(5))}월`
const ymLabel = (ym: YearMonth) => `${ym.slice(0, 4)}년 ${Number(ym.slice(5))}월`

const isExpense = (t: Transaction) => t.type === 'expense' && t.amount !== null
const isIncome = (t: Transaction) => t.type === 'income' && t.amount !== null
const sum = (list: Transaction[]) => list.reduce((s, t) => s + (t.amount ?? 0), 0)

function kstTime(iso: string): string {
  const d = new Date(new Date(iso).getTime() + 9 * 3600_000)
  return `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`
}

function daysInMonth(ym: YearMonth): number {
  const [y, m] = ym.split('-').map(Number)
  return new Date(Date.UTC(y, m, 0)).getUTCDate()
}

/** 하루 평균을 낼 날 수: 지난 달은 그 달 전체, 이번 달은 오늘까지 */
function elapsedDays(ym: YearMonth, today: string): number {
  const todayYm = today.slice(0, 7)
  if (todayYm === ym) return Number(today.slice(8, 10))
  return daysInMonth(ym)
}

function groupBy<K>(list: Transaction[], key: (t: Transaction) => K): Map<K, Transaction[]> {
  const m = new Map<K, Transaction[]>()
  for (const t of list) m.set(key(t), [...(m.get(key(t)) ?? []), t])
  return m
}

export function buildStatsWorkbook(input: ReportInput): Sheet[] {
  const { ym, txs, categories, members, cards, budgets } = input
  const catById = new Map(categories.map((x) => [x.id, x]))
  const cardById = new Map(cards.map((x) => [x.id, x]))
  const memberName = (id: string | null) => members.find((m) => m.user_id === id)?.display_name ?? '알 수 없음'
  const catName = (id: string | null) => (id ? catById.get(id)?.name ?? '미분류' : '미분류')
  const content = (t: Transaction) => t.memo || t.merchant || catName(t.category_id)

  const inMonth = (m: YearMonth) => txs.filter((t) => toYearMonth(t.occurred_at) === m)
  const month = inMonth(ym)
  const prev = inMonth(shiftMonth(ym, -1))
  const expenses = month.filter(isExpense)
  const incomes = month.filter(isIncome)
  const totalExpense = sum(expenses)
  const pendingCount = month.filter((t) => t.status === 'pending').length
  const note = `금액이 정해지지 않은 내역은 합계에서 빠져요${pendingCount ? ` · 확인 필요 ${pendingCount}건` : ''}`

  // ── 요약 ──────────────────────────────────────────
  const stat = (list: Transaction[], m: YearMonth) => {
    const inc = sum(list.filter(isIncome))
    const exp = sum(list.filter(isExpense))
    return { inc, exp, bal: inc - exp, n: list.filter(isExpense).length, avg: Math.round(exp / Math.max(1, elapsedDays(m, input.today))) }
  }
  const now = stat(month, ym)
  const before = stat(prev, shiftMonth(ym, -1))
  const totalBudget = budgets.reduce((s, b) => s + b.amount, 0)
  const row = (label: string, a: number, b: number, kind: 'money' | 'count' = 'money'): Cell[] => {
    const cell = kind === 'money' ? money : count
    return [c(label, 'bold'), cell(a), cell(b), cell(a - b), pct(b ? (a - b) / Math.abs(b) : null)]
  }
  const summaryRows: Cell[][] = [
    [c(`${input.householdName} ${ymLabel(ym)} 가계부`, 'title')],
    [c(`만든 날 ${input.today} · ${note}`, 'note')],
    [],
    head('항목', '이번 달', '지난달', '증감', '증감률'),
    row('수입', now.inc, before.inc),
    row('지출', now.exp, before.exp),
    row('남은 돈 (수입-지출)', now.bal, before.bal),
    row('지출 건수', now.n, before.n, 'count'),
    row('하루 평균 지출', now.avg, before.avg),
  ]
  if (totalBudget > 0) {
    summaryRows.push([c('이번 달 예산', 'bold'), money(totalBudget)])
    summaryRows.push([c('예산 남음', 'bold'), money(totalBudget - now.exp)])
    summaryRows.push([c('예산 사용률', 'bold'), pct(now.exp / totalBudget)])
  }
  summaryRows.push([], [c('가장 큰 지출 5건', 'bold')], head('순위', '날짜', '내용', '카테고리', '금액'))
  ;[...expenses].sort((a, b) => (b.amount ?? 0) - (a.amount ?? 0)).slice(0, 5).forEach((t, i) => {
    summaryRows.push([`${i + 1}위`, toKstDate(t.occurred_at), content(t), catName(t.category_id), money(t.amount)])
  })
  const summary: Sheet = {
    name: '요약',
    rows: summaryRows,
    colWidths: [20, 16, 26, 14, 14],
    charts: [{
      type: 'column', title: '이번 달과 지난달', categories: { col: 0, from: 4, to: 5 },
      series: [{ name: '이번 달', values: { col: 1, from: 4, to: 5 }, color: EXPENSE_COLOR }, { name: '지난달', values: { col: 2, from: 4, to: 5 }, color: 'C9BBAA' }],
      at: { col: 6, row: 2, cols: 7, rows: 16 },
    }],
  }

  // ── 월별 추이 ──────────────────────────────────────
  const months = lastMonths(ym, TREND_MONTHS)
  const trendRows: Cell[][] = [
    [c(`최근 ${TREND_MONTHS}개월 수입·지출`, 'title')], [c(note, 'note')], [],
    head('월', '수입', '지출', '남은 돈', '지출 건수'),
  ]
  const monthStats = months.map((m) => ({ m, ...stat(inMonth(m), m) }))
  for (const s of monthStats) trendRows.push([`${s.m.slice(2, 4)}년 ${monthLabel(s.m)}`, money(s.inc), money(s.exp), money(s.bal), count(s.n)])
  const tFrom = 4
  const tTo = tFrom + months.length - 1
  const active = monthStats.filter((s) => s.inc || s.exp)
  const avg = (f: (s: (typeof monthStats)[number]) => number) => (active.length ? Math.round(active.reduce((a, s) => a + f(s), 0) / active.length) : 0)
  trendRows.push(
    [c('합계', 'bold'), c(monthStats.reduce((a, s) => a + s.inc, 0), 'moneyBold'), c(monthStats.reduce((a, s) => a + s.exp, 0), 'moneyBold'), c(monthStats.reduce((a, s) => a + s.bal, 0), 'moneyBold'), count(monthStats.reduce((a, s) => a + s.n, 0))],
    [c('월 평균 (기록 있는 달)', 'bold'), money(avg((s) => s.inc)), money(avg((s) => s.exp)), money(avg((s) => s.bal))],
  )
  const trend: Sheet = {
    name: '월별 추이',
    rows: trendRows,
    colWidths: [20, 16, 16, 16, 12],
    freezeRows: 4,
    charts: [
      { type: 'column', title: '월별 수입과 지출', categories: { col: 0, from: tFrom, to: tTo },
        series: [{ name: '수입', values: { col: 1, from: tFrom, to: tTo }, color: INCOME_COLOR }, { name: '지출', values: { col: 2, from: tFrom, to: tTo }, color: EXPENSE_COLOR }],
        at: { col: 6, row: 2, cols: 9, rows: 16 } },
      { type: 'line', title: '월별 남은 돈', categories: { col: 0, from: tFrom, to: tTo },
        series: [{ name: '남은 돈', values: { col: 3, from: tFrom, to: tTo }, color: '2B2118' }],
        at: { col: 6, row: 19, cols: 9, rows: 14 } },
    ],
  }

  // ── 카테고리별 ─────────────────────────────────────
  const budgetBy = new Map(budgets.map((b) => [b.category_id, b.amount]))
  const byCat = groupBy(expenses, (t) => t.category_id)
  const catKeys = new Set<string | null>([...byCat.keys(), ...budgetBy.keys()])
  const catRows = [...catKeys]
    .map((id) => {
      const list = byCat.get(id) ?? []
      return { id, name: catName(id), amount: sum(list), n: list.length, budget: id ? budgetBy.get(id) ?? null : null }
    })
    .sort((a, b) => b.amount - a.amount || a.name.localeCompare(b.name))
  const categoryRowsOut: Cell[][] = [
    [c(`${ymLabel(ym)} 카테고리별 지출`, 'title')], [c(note, 'note')],
    head('카테고리', '지출', '비율', '건수', '예산', '예산 대비', '남은 예산'),
  ]
  for (const r of catRows) {
    categoryRowsOut.push([
      r.name, money(r.amount), pct(totalExpense ? r.amount / totalExpense : 0), count(r.n),
      money(r.budget), pct(r.budget ? r.amount / r.budget : null), money(r.budget === null ? null : r.budget - r.amount),
    ])
  }
  const budgetSum = catRows.reduce((s, r) => s + (r.budget ?? 0), 0)
  categoryRowsOut.push([c('합계', 'bold'), c(totalExpense, 'moneyBold'), pct(totalExpense ? 1 : 0), count(expenses.length), c(budgetSum || null, 'moneyBold')])
  const spentCats = catRows.filter((r) => r.amount > 0).length
  const categoriesSheet: Sheet = {
    name: '카테고리별',
    rows: categoryRowsOut,
    colWidths: [16, 15, 10, 10, 15, 11, 15],
    freezeRows: 3,
    charts: spentCats
      ? [{ type: 'doughnut', title: '카테고리별 지출 비율', categories: { col: 0, from: 3, to: 2 + spentCats },
          series: [{ name: '지출', values: { col: 1, from: 3, to: 2 + spentCats } }], pointColors: PALETTE, at: { col: 8, row: 1, cols: 7, rows: 17 } }]
      : [],
  }

  // ── 카테고리 추이 (상위 6개 + 기타) ─────────────────
  const yearExpenses = txs.filter((t) => isExpense(t) && months.includes(toYearMonth(t.occurred_at)))
  const topCats = [...groupBy(yearExpenses, (t) => t.category_id).entries()]
    .map(([id, list]) => ({ id, total: sum(list) }))
    .sort((a, b) => b.total - a.total)
  const shown = topCats.slice(0, 6).map((x) => x.id)
  const hasOther = topCats.length > shown.length
  const catTrendRows: Cell[][] = [
    [c(`최근 ${TREND_MONTHS}개월 카테고리별 지출`, 'title')], [c('지출이 많은 카테고리 6개, 나머지는 기타', 'note')],
    head('월', ...shown.map(catName), ...(hasOther ? ['기타'] : []), '합계'),
  ]
  for (const m of months) {
    const list = yearExpenses.filter((t) => toYearMonth(t.occurred_at) === m)
    const vals = shown.map((id) => sum(list.filter((t) => t.category_id === id)))
    const other = sum(list.filter((t) => !shown.includes(t.category_id)))
    catTrendRows.push([`${m.slice(2, 4)}년 ${monthLabel(m)}`, ...vals.map(money), ...(hasOther ? [money(other)] : []), c(sum(list), 'moneyBold')])
  }
  const seriesCount = shown.length + (hasOther ? 1 : 0)
  const catTrend: Sheet = {
    name: '카테고리 추이',
    rows: catTrendRows,
    colWidths: [12, ...Array(seriesCount).fill(14), 16],
    freezeRows: 3,
    charts: seriesCount
      ? [{ type: 'stackedColumn', title: '월별 카테고리 지출', categories: { col: 0, from: 3, to: 2 + months.length },
          series: Array.from({ length: seriesCount }, (_, i) => ({
            name: i < shown.length ? catName(shown[i]) : '기타',
            values: { col: i + 1, from: 3, to: 2 + months.length },
            color: i < shown.length ? PALETTE[i] : PALETTE[7],
          })),
          at: { col: seriesCount + 3, row: 1, cols: 9, rows: 18 } }]
      : [],
  }

  // ── 결제수단별 ─────────────────────────────────────
  const byPay = [...groupBy(expenses, (t) => paymentKey(t, cardById).key).values()]
    .map((list) => ({ label: paymentKey(list[0], cardById).label, amount: sum(list), n: list.length }))
    .sort((a, b) => b.amount - a.amount)
  const payRows: Cell[][] = [
    [c(`${ymLabel(ym)} 결제수단별 지출`, 'title')], [c('카드 알림으로 들어온 내역은 카드로, 직접 입력은 고른 결제수단으로 묶어요', 'note')],
    head('결제수단', '지출', '비율', '건수'),
    ...byPay.map((r) => [r.label, money(r.amount), pct(totalExpense ? r.amount / totalExpense : 0), count(r.n)]),
    [c('합계', 'bold'), c(totalExpense, 'moneyBold'), pct(totalExpense ? 1 : 0), count(expenses.length)],
  ]
  const paySheet: Sheet = {
    name: '결제수단별',
    rows: payRows,
    colWidths: [20, 15, 10, 10],
    charts: byPay.length
      ? [{ type: 'bar', title: '결제수단별 지출', categories: { col: 0, from: 3, to: 2 + byPay.length },
          series: [{ name: '지출', values: { col: 1, from: 3, to: 2 + byPay.length }, color: EXPENSE_COLOR }],
          at: { col: 5, row: 1, cols: 8, rows: Math.max(12, byPay.length * 2 + 4) } }]
      : [],
  }

  // ── 가족별 ─────────────────────────────────────────
  const people = [...new Set([...members.map((m) => m.user_id), ...month.map((t) => t.author_id ?? '')])]
  const famRows = people
    .map((id) => {
      const ex = expenses.filter((t) => (t.author_id ?? '') === id)
      return { name: memberName(id || null), amount: sum(ex), n: ex.length, income: sum(incomes.filter((t) => (t.author_id ?? '') === id)) }
    })
    .filter((r) => r.amount || r.income || members.some((m) => m.display_name === r.name))
    .sort((a, b) => b.amount - a.amount)
  const famSpent = famRows.filter((r) => r.amount > 0).length
  const famSheet: Sheet = {
    name: '가족별',
    rows: [
      [c(`${ymLabel(ym)} 가족별`, 'title')], [c('기록한 사람 기준 (카드 알림은 카드 주인 기준)', 'note')],
      head('이름', '지출', '비율', '지출 건수', '수입'),
      ...famRows.map((r) => [r.name, money(r.amount), pct(totalExpense ? r.amount / totalExpense : 0), count(r.n), money(r.income)]),
    ],
    colWidths: [14, 15, 10, 11, 15],
    charts: famSpent
      ? [{ type: 'pie', title: '가족별 지출', categories: { col: 0, from: 3, to: 2 + famSpent },
          series: [{ name: '지출', values: { col: 1, from: 3, to: 2 + famSpent } }], pointColors: PALETTE, at: { col: 6, row: 1, cols: 7, rows: 15 } }]
      : [],
  }

  // ── 일별 ───────────────────────────────────────────
  const days = daysInMonth(ym)
  const dayRows: Cell[][] = [[c(`${ymLabel(ym)} 날짜별`, 'title')], [c(note, 'note')], head('날짜', '요일', '수입', '지출', '누적 지출')]
  let running = 0
  for (let d = 1; d <= days; d++) {
    const date = `${ym}-${String(d).padStart(2, '0')}`
    const list = month.filter((t) => toKstDate(t.occurred_at) === date)
    const exp = sum(list.filter(isExpense))
    running += exp
    const wd = WEEKDAYS[new Date(`${date}T00:00:00Z`).getUTCDay()]
    // 이번 달은 오늘 뒤 날짜의 누적을 비워 둔다 (그래프가 평평하게 이어지지 않게)
    dayRows.push([`${Number(ym.slice(5))}/${d}`, wd, money(sum(list.filter(isIncome)) || null), money(exp || null), money(date > input.today ? null : running)])
  }
  const dTo = 2 + days
  const daily: Sheet = {
    name: '일별',
    rows: dayRows,
    colWidths: [10, 7, 14, 14, 15],
    freezeRows: 3,
    charts: [
      { type: 'column', title: '날짜별 지출', categories: { col: 0, from: 3, to: dTo }, series: [{ name: '지출', values: { col: 3, from: 3, to: dTo }, color: EXPENSE_COLOR }], at: { col: 6, row: 1, cols: 10, rows: 15 } },
      { type: 'line', title: '누적 지출', categories: { col: 0, from: 3, to: dTo }, series: [{ name: '누적 지출', values: { col: 4, from: 3, to: dTo }, color: '2B2118' }], at: { col: 6, row: 17, cols: 10, rows: 15 } },
    ],
  }

  // ── 내역 ───────────────────────────────────────────
  const list = [...month].sort((a, b) => a.occurred_at.localeCompare(b.occurred_at))
  const SOURCE: Record<string, string> = { manual: '직접 입력', notification: '카드 알림', excel: '엑셀' }
  const payLabel = (t: Transaction) => (t.type === 'income' ? '' : (() => { const p = paymentKey(t, cardById); return p.key === 'none' ? '' : p.label })())
  const txRows: Cell[][] = [
    head('날짜', '시간', '구분', '카테고리', '내용', '가맹점', '금액', '결제수단', '기록한 사람', '상태', '입력 방법'),
    ...list.map((t) => [
      toKstDate(t.occurred_at), kstTime(t.occurred_at), t.type === 'expense' ? '지출' : '수입', catName(t.category_id),
      t.memo ?? '', t.merchant ?? '', money(t.amount), payLabel(t), memberName(t.author_id),
      t.status === 'pending' ? '확인 필요' : '확인됨', SOURCE[t.source] ?? t.source,
    ]),
  ]
  const txSheet: Sheet = {
    name: '내역',
    rows: txRows,
    colWidths: [12, 7, 7, 12, 22, 22, 14, 16, 11, 10, 10],
    freezeRows: 1,
    autoFilter: { headerRow: 0, lastRow: Math.max(1, list.length), lastCol: 10 },
  }

  return [summary, trend, categoriesSheet, catTrend, paySheet, famSheet, daily, txSheet]
}
