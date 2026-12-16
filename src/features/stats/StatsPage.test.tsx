import { screen } from '@testing-library/react'
import { vi } from 'vitest'
import StatsPage from './StatsPage'
import { renderWithApp, cat, tx } from '../../test-utils'

const st = vi.hoisted(() => ({ txs: [] as unknown[] }))
vi.mock('../../data/transactions', () => ({
  useTransactionsBetween: () => ({ data: st.txs, isLoading: false }),
}))
vi.mock('../../data/categories', () => ({ useCategories: () => ({ data: [cat('food', '식비')] }) }))
vi.mock('../../data/cards', () => ({
  useCards: () => ({ data: [{ id: 'card1', household_id: 'h1', owner_id: 'u-mom', issuer: 'kb', last4: '1234', nickname: null }] }),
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
