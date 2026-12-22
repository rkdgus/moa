import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { vi } from 'vitest'
import TransactionListPage from './TransactionListPage'
import { renderWithApp, cat, tx } from '../../test-utils'

const rows = vi.hoisted(() => ({ list: [] as unknown[] }))
vi.mock('../../data/transactions', () => ({
  useTransactions: () => ({ data: rows.list, isLoading: false }),
  addTransaction: vi.fn(), updateTransaction: vi.fn(), deleteTransaction: vi.fn(),
}))
vi.mock('../../data/categories', () => ({
  useCategories: () => ({ data: [cat('c-food', '식비'), cat('c-pay', '급여', 'income')] }),
}))

beforeEach(() => {
  rows.list = [
    tx({ id: 'a', occurred_at: '2026-12-10T03:00:00Z', amount: 8000, category_id: 'c-food', memo: '점심', author_id: 'u-mom' }),
    tx({ id: 'b', occurred_at: '2026-12-10T05:00:00Z', amount: 4500, merchant: '스타벅스', author_id: 'u-dad', status: 'pending', source: 'notification' }),
    tx({ id: 'c', occurred_at: '2026-12-01T00:00:00Z', amount: 3000000, type: 'income', category_id: 'c-pay', author_id: 'u-dad' }),
  ]
})

test('list groups by day and shows author and pending badge', () => {
  renderWithApp(<TransactionListPage />, '/transactions?ym=2026-12')
  const groups = screen.getAllByRole('list', { name: /일/ })
  expect(groups).toHaveLength(2)
  const first = within(groups[0])
  expect(first.getByText('점심')).toBeInTheDocument()
  expect(first.getByText('-8,000원')).toBeInTheDocument()
  expect(first.getByText('스타벅스')).toBeInTheDocument()
  expect(first.getByText('확인 필요')).toBeInTheDocument()
  expect(first.getAllByText(/아빠/).length).toBeGreaterThan(0)
  expect(within(groups[1]).getByText('+3,000,000원')).toBeInTheDocument()
})

test('filter by member hides other members rows', async () => {
  renderWithApp(<TransactionListPage />, '/transactions?ym=2026-12')
  await userEvent.selectOptions(screen.getByLabelText('멤버'), 'u-mom')
  expect(screen.getByText('점심')).toBeInTheDocument()
  expect(screen.queryByText('스타벅스')).toBeNull()
})

test('pending filter from query string', () => {
  renderWithApp(<TransactionListPage />, '/transactions?ym=2026-12&status=pending')
  expect(screen.getByText('스타벅스')).toBeInTheDocument()
  expect(screen.queryByText('점심')).toBeNull()
})

test('row without amount shows 금액 입력 필요', () => {
  rows.list = [tx({ id: 'z', amount: null, status: 'pending', merchant: 'NETFLIX.COM', memo: 'USD 12.99' })]
  renderWithApp(<TransactionListPage />, '/transactions?ym=2026-12')
  expect(screen.getByText('금액 입력 필요')).toBeInTheDocument()
})

describe('calendar view', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-22T06:00:00Z'))
  })
  afterEach(() => vi.useRealTimers())

  test('shows each day spending, no-spend days, and the chosen day entries', async () => {
    renderWithApp(<TransactionListPage />, '/transactions?ym=2026-12')
    await userEvent.click(screen.getByRole('tab', { name: '달력' }))
    expect(screen.getByText('쓴 돈').parentElement).toHaveTextContent('12,500원')
    expect(screen.getByText('무지출한 날').parentElement).toHaveTextContent('21일')
    expect(screen.getByRole('button', { name: '12월 10일 지출 12,500원' })).toHaveTextContent('1.3만')
    expect(screen.getByRole('button', { name: '12월 9일 무지출' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /12월 23일/ })).toBeNull()
    // 오늘이 먼저 골라져 있다
    expect(screen.getByRole('heading', { name: /12월 22일/ })).toBeInTheDocument()
    expect(screen.getByText('이날은 쓴 돈이 없어요')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: '12월 10일 지출 12,500원' }))
    expect(screen.getByRole('heading', { name: /12월 10일/ })).toBeInTheDocument()
    expect(screen.getByText('점심')).toBeInTheDocument()
    expect(screen.getByText('스타벅스')).toBeInTheDocument()
  })

  test('the calendar choice stays in the address so back keeps it', () => {
    renderWithApp(<TransactionListPage />, '/transactions?ym=2026-12&view=calendar')
    expect(screen.getByRole('tab', { name: '달력' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('button', { name: '12월 1일 수입 3,000,000원' })).toBeInTheDocument()
  })
})
