import { buildStatsWorkbook, statsFileName, type ReportInput } from './report'
import { cat, tx } from '../test-utils'
import type { Cell, Sheet } from './xlsx'

const v = (cell: Cell | undefined) => (cell !== null && typeof cell === 'object' ? cell.v : cell)
const rowsOf = (sheets: Sheet[], name: string) => sheets.find((s) => s.name === name)!.rows.map((r) => r.map(v))
const find = (rows: unknown[][], label: string) => rows.find((r) => r[0] === label)

const base: ReportInput = {
  ym: '2026-12',
  householdName: '우리집',
  today: '2026-12-16',
  categories: [cat('food', '식비'), cat('cafe', '카페'), cat('pay', '급여', 'income')],
  members: [{ household_id: 'h1', user_id: 'u-mom', role: 'owner', display_name: '엄마' }, { household_id: 'h1', user_id: 'u-dad', role: 'member', display_name: '아빠' }],
  cards: [{ id: 'c1', household_id: 'h1', owner_id: 'u-mom', issuer: 'kb', last4: '1234', nickname: null }],
  budgets: [{ id: 'b1', household_id: 'h1', year_month: '2026-12', category_id: 'food', amount: 100000 }],
  txs: [
    tx({ amount: 3000000, type: 'income', category_id: 'pay', author_id: 'u-mom', occurred_at: '2026-12-10T03:00:00Z' }),
    tx({ amount: 60000, category_id: 'food', author_id: 'u-mom', card_id: 'c1', card_issuer: 'kb', payment_method: 'card', occurred_at: '2026-12-01T03:00:00Z', merchant: '마트' }),
    tx({ amount: 20000, category_id: 'cafe', author_id: 'u-dad', payment_method: 'cash', occurred_at: '2026-12-02T03:00:00Z', memo: '커피' }),
    tx({ amount: null, status: 'pending', author_id: 'u-dad', occurred_at: '2026-12-03T03:00:00Z', merchant: '쿠팡' }),
    tx({ amount: 50000, category_id: 'food', author_id: 'u-mom', payment_method: 'cash', occurred_at: '2026-11-05T03:00:00Z' }),
  ],
}

test('file name and sheet order', () => {
  expect(statsFileName('2026-12')).toBe('moa-stats-2026-12.xlsx')
  expect(buildStatsWorkbook(base).map((s) => s.name)).toEqual(['요약', '월별 추이', '카테고리별', '카테고리 추이', '결제수단별', '가족별', '일별', '내역'])
})

test('summary compares with last month and averages per elapsed day', () => {
  const rows = rowsOf(buildStatsWorkbook(base), '요약')
  expect(find(rows, '수입')).toEqual(['수입', 3000000, 0, 3000000, null])
  expect(find(rows, '지출')).toEqual(['지출', 80000, 50000, 30000, 0.6])
  expect(find(rows, '지출 건수')?.slice(0, 3)).toEqual(['지출 건수', 2, 1])
  expect(find(rows, '하루 평균 지출')?.slice(0, 3)).toEqual(['하루 평균 지출', 5000, Math.round(50000 / 30)])
  expect(find(rows, '예산 남음')?.[1]).toBe(20000)
  expect(find(rows, '예산 사용률')?.[1]).toBe(0.8)
  expect(rows[1][0]).toContain('확인 필요 1건')
  expect(rows.find((r) => r[0] === '1위')).toEqual(['1위', '2026-12-01', '마트', '식비', 60000])
})

test('monthly trend has 12 months ending at the chosen month', () => {
  const sheet = buildStatsWorkbook(base).find((s) => s.name === '월별 추이')!
  const rows = sheet.rows.map((r) => r.map(v))
  expect(rows[4][0]).toBe('26년 1월')
  expect(rows[15]).toEqual(['26년 12월', 3000000, 80000, 2920000, 2])
  expect(rows[14].slice(0, 3)).toEqual(['26년 11월', 0, 50000])
  expect(sheet.charts![0].categories).toEqual({ col: 0, from: 4, to: 15 })
})

test('category sheet includes budget usage and a doughnut of spent categories', () => {
  const sheet = buildStatsWorkbook(base).find((s) => s.name === '카테고리별')!
  const rows = sheet.rows.map((r) => r.map(v))
  expect(rows[3]).toEqual(['식비', 60000, 0.75, 1, 100000, 0.6, 40000])
  expect(rows[4]).toEqual(['카페', 20000, 0.25, 1, null, null, null])
  expect(sheet.charts![0].type).toBe('doughnut')
  expect(sheet.charts![0].categories).toEqual({ col: 0, from: 3, to: 4 })
})

test('payment, family and daily sheets', () => {
  const sheets = buildStatsWorkbook(base)
  const pay = rowsOf(sheets, '결제수단별')
  expect(pay[3]).toEqual(['국민카드 1234', 60000, 0.75, 1])
  expect(pay[4]).toEqual(['현금', 20000, 0.25, 1])
  const fam = rowsOf(sheets, '가족별')
  expect(fam[3]).toEqual(['엄마', 60000, 0.75, 1, 3000000])
  expect(fam[4]).toEqual(['아빠', 20000, 0.25, 1, 0])
  const daily = rowsOf(sheets, '일별')
  expect(daily).toHaveLength(3 + 31)
  expect(daily[3]).toEqual(['12/1', '화', null, 60000, 60000])
  expect(daily[4]).toEqual(['12/2', '수', null, 20000, 80000])
  expect(daily[3 + 16][4]).toBeNull() // 12/17: 오늘(12/16) 뒤는 누적 비움
})

test('transaction list keeps pending rows with blank amount and has a filter', () => {
  const sheet = buildStatsWorkbook(base).find((s) => s.name === '내역')!
  const rows = sheet.rows.map((r) => r.map(v))
  expect(rows).toHaveLength(1 + 4)
  expect(rows[1]).toEqual(['2026-12-01', '12:00', '지출', '식비', '', '마트', 60000, '국민카드 1234', '엄마', '확인됨', '직접 입력'])
  expect(rows[3].slice(6, 10)).toEqual([null, '', '아빠', '확인 필요'])
  expect(sheet.autoFilter).toEqual({ headerRow: 0, lastRow: 4, lastCol: 10 })
})

test('empty month still builds without charts that point at nothing', () => {
  const sheets = buildStatsWorkbook({ ...base, txs: [], budgets: [] })
  expect(sheets.find((s) => s.name === '카테고리별')!.charts).toEqual([])
  expect(sheets.find((s) => s.name === '결제수단별')!.charts).toEqual([])
  expect(sheets.find((s) => s.name === '카테고리 추이')!.charts).toEqual([])
})
