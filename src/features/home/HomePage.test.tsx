import { screen } from '@testing-library/react'
import { vi } from 'vitest'
import HomePage from './HomePage'
import { renderWithApp, cat, tx } from '../../test-utils'

const st = vi.hoisted(() => ({ txs: [] as unknown[] }))
vi.mock('../../data/transactions', () => ({
  useTransactions: () => ({ data: st.txs, isLoading: false }),
  addTransaction: vi.fn(), updateTransaction: vi.fn(), deleteTransaction: vi.fn(),
}))
vi.mock('../../data/categories', () => ({ useCategories: () => ({ data: [cat('food', '식비'), cat('cafe', '카페'), cat('pay', '급여', 'income')] }) }))
vi.mock('../../data/budgets', () => ({
  useBudgets: () => ({
    data: [
      { id: 'b1', household_id: 'h1', year_month: '2026-12', category_id: 'food', amount: 100000 },
      { id: 'b2', household_id: 'h1', year_month: '2026-12', category_id: 'cafe', amount: 100000 },
    ],
  }),
}))

test('home shows month totals including pending', () => {
  st.txs = [
    tx({ amount: 3000000, type: 'income', category_id: 'pay' }),
    tx({ amount: 85000, category_id: 'food' }),
    tx({ amount: 15000, category_id: 'food', status: 'pending' }),
  ]
  renderWithApp(<HomePage />, '/?ym=2026-12')
  expect(screen.getByLabelText('수입')).toHaveTextContent('3,000,000원')
  expect(screen.getByLabelText('지출')).toHaveTextContent('100,000원')
  expect(screen.getByLabelText('잔액')).toHaveTextContent('2,900,000원')
})

test('home shows pending badge only when pending exist', () => {
  st.txs = [tx({ amount: 1000, category_id: 'food' })]
  const { unmount } = renderWithApp(<HomePage />, '/?ym=2026-12')
  expect(screen.queryByRole('link', { name: /확인 필요/ })).toBeNull()
  unmount()
  st.txs = [tx({ amount: 1000, status: 'pending' }), tx({ amount: 2000, status: 'pending' })]
  renderWithApp(<HomePage />, '/?ym=2026-12')
  expect(screen.getByRole('link', { name: /확인 필요 2건/ })).toHaveAttribute('href', '/transactions?ym=2026-12&status=pending')
})

test('home lists budget warnings', () => {
  st.txs = [tx({ amount: 85000, category_id: 'food' }), tx({ amount: 10000, category_id: 'cafe' })]
  renderWithApp(<HomePage />, '/?ym=2026-12')
  const warn = screen.getByRole('list', { name: '예산 경고' })
  expect(warn).toHaveTextContent('식비')
  expect(warn).not.toHaveTextContent('카페')
})

test('home totals skip rows without amount and count them as pending', () => {
  st.txs = [tx({ amount: 1000 }), tx({ amount: null, status: 'pending' })]
  renderWithApp(<HomePage />, '/?ym=2026-12')
  expect(screen.getByLabelText('지출')).toHaveTextContent('1,000원')
  expect(screen.getByRole('link', { name: /확인 필요 1건/ })).toBeInTheDocument()
})
