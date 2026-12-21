import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { vi } from 'vitest'
import StatsPage from './StatsPage'
import { renderWithApp, cat, tx } from '../../test-utils'

const st = vi.hoisted(() => ({ txs: [] as unknown[] }))
vi.mock('../../data/transactions', () => ({
  useTransactionsBetween: () => ({ data: st.txs, isLoading: false }),
}))
vi.mock('../../data/categories', () => ({ useCategories: () => ({ data: [cat('food', '식비'), cat('cafe', '카페')] }) }))
vi.mock('../../data/cards', () => ({
  useCards: () => ({ data: [{ id: 'card1', household_id: 'h1', owner_id: 'u-mom', issuer: 'kb', last4: '1234', nickname: null }] }),
}))
const ex = vi.hoisted(() => ({ run: vi.fn() }))
vi.mock('./exportExcel', () => ({
  exportStatsExcel: ex.run,
  AppUpdateNeeded: class AppUpdateNeeded extends Error {},
}))
vi.mock('recharts', async () => {
  const React = await import('react')
  const Pass = ({ children }: { children?: React.ReactNode }) => React.createElement('div', null, children)
  return { ResponsiveContainer: Pass, BarChart: Pass, Bar: () => null, CartesianGrid: () => null, Legend: () => null, Tooltip: () => null, XAxis: () => null, YAxis: () => null }
})

test('stats shows payment method section', () => {
  st.txs = [
    tx({ amount: 12000, category_id: 'food', payment_method: 'cash' }),
    tx({ amount: 30000, category_id: 'food', card_id: 'card1', card_issuer: 'kb', payment_method: 'card' }),
  ]
  renderWithApp(<StatsPage />, '/stats?ym=2026-12')
  expect(screen.getByRole('heading', { name: /결제수단별/ })).toBeInTheDocument()
  const list = screen.getByRole('list', { name: '결제수단별 지출' })
  expect(list).toHaveTextContent('현금')
  expect(list).toHaveTextContent('12,000원')
  expect(list).toHaveTextContent('국민카드 1234')
})

test('excel button exports the selected month', async () => {
  ex.run.mockResolvedValue(undefined)
  renderWithApp(<StatsPage />, '/stats?ym=2026-11')
  await userEvent.click(screen.getByRole('button', { name: /엑셀로 받기/ }))
  expect(ex.run).toHaveBeenCalledWith(expect.objectContaining({ householdId: 'h1', householdName: '우리집', ym: '2026-11' }))
})

test('excel button explains failures', async () => {
  ex.run.mockRejectedValue(new Error('network'))
  renderWithApp(<StatsPage />, '/stats?ym=2026-11')
  await userEvent.click(screen.getByRole('button', { name: /엑셀로 받기/ }))
  expect(await screen.findByRole('alert')).toHaveTextContent('엑셀 파일을 만들지 못했어요')
})

test('category changes vs last month (same days so far)', () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-21T06:00:00Z'))
  try {
    st.txs = [
      tx({ amount: 90000, category_id: 'food', occurred_at: '2026-12-05T03:00:00Z' }),
      tx({ amount: 40000, category_id: 'food', occurred_at: '2026-11-05T03:00:00Z' }),
      tx({ amount: 12000, category_id: 'cafe', occurred_at: '2026-11-06T03:00:00Z' }),
      tx({ amount: 99000, category_id: 'cafe', occurred_at: '2026-11-28T03:00:00Z' }),
    ]
    renderWithApp(<StatsPage />, '/stats?ym=2026-12')
    expect(screen.getByRole('heading', { name: '지난달 이맘때와 비교' })).toBeInTheDocument()
    const items = screen.getByRole('list', { name: '지난달과 비교' }).querySelectorAll('li')
    expect(items[0]).toHaveTextContent('식비')
    expect(items[0]).toHaveTextContent('+50,000원')
    expect(items[0]).toHaveTextContent('지난달 40,000원')
    expect(items[1]).toHaveTextContent('카페')
    expect(items[1]).toHaveTextContent('-12,000원')
  } finally {
    vi.useRealTimers()
  }
})
