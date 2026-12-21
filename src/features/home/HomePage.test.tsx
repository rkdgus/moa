import { screen } from '@testing-library/react'
import { vi } from 'vitest'
import HomePage from './HomePage'
import { renderWithApp, cat, tx } from '../../test-utils'

const st = vi.hoisted(() => ({ txs: [] as unknown[], prev: [] as unknown[] }))
vi.mock('../../data/transactions', () => ({
  useTransactions: (ym: string) => ({ data: ym === '2026-11' ? st.prev : st.txs, isLoading: false }),
  addTransaction: vi.fn(), updateTransaction: vi.fn(), deleteTransaction: vi.fn(), confirmTransaction: vi.fn(),
}))
vi.mock('../../data/categories', () => ({ useCategories: () => ({ data: [cat('food', '식비'), cat('cafe', '카페'), cat('pay', '급여', 'income')] }) }))
const cardsState = vi.hoisted(() => ({ goal: null as number | null }))
vi.mock('../../data/cards', () => ({
  useCards: () => ({ data: [{ id: 'card1', household_id: 'h1', owner_id: 'u-mom', issuer: 'kb', last4: '1234', nickname: null, monthly_goal: cardsState.goal }] }),
}))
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

test('home shows payment method breakdown', () => {
  st.txs = [
    tx({ amount: 50000, category_id: 'food', card_id: 'card1', card_issuer: 'kb', payment_method: 'card' }),
    tx({ amount: 20000, category_id: 'food', payment_method: 'cash' }),
    tx({ amount: 7000, category_id: 'cafe', payment_method: null }),
  ]
  renderWithApp(<HomePage />, '/?ym=2026-12')
  const list = screen.getByRole('list', { name: '결제수단별' })
  expect(list).toHaveTextContent('국민카드 1234')
  expect(list).toHaveTextContent('50,000원')
  expect(list).toHaveTextContent('현금')
  expect(list).toHaveTextContent('20,000원')
  expect(list).toHaveTextContent('미지정')
  expect(list).toHaveTextContent('7,000원')
})

test('home tiles keep long amounts on one line', () => {
  st.txs = [tx({ amount: 9876543, category_id: 'food' })]
  renderWithApp(<HomePage />, '/?ym=2026-12')
  const amount = screen.getByLabelText('지출').querySelector('[data-amount]')!
  expect(amount).toHaveTextContent('9,876,543원')
  expect(amount.className).toContain('whitespace-nowrap')
})

test('home amount shrinks to fit the tile when it is wider than the tile (big phone fonts, narrow screens)', () => {
  // 글자 너비 = 글자 크기 × 5, 타일 안쪽 폭 = 100px 로 흉내 낸다
  const cw = vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(function (this: HTMLElement) { return this.dataset.amount !== undefined ? 100 : 0 })
  const sw = vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockImplementation(function (this: HTMLElement) { return (parseFloat(this.style.fontSize) || 28) * 5 })
  try {
    st.txs = [tx({ amount: 342470, category_id: 'food' })]
    renderWithApp(<HomePage />, '/?ym=2026-12')
    const amount = screen.getByLabelText('지출').querySelector<HTMLElement>('[data-amount]')!
    const size = parseFloat(amount.style.fontSize)
    expect(size * 5).toBeLessThanOrEqual(100)
    expect(size).toBeGreaterThanOrEqual(14)
    expect(screen.getByLabelText('잔액').className).not.toContain('text-muted')
  } finally {
    cw.mockRestore()
    sw.mockRestore()
  }
})

test('tapping a recent transaction opens its detail sheet', async () => {
  const { default: userEvent } = await import('@testing-library/user-event')
  st.txs = [tx({ amount: 11900, category_id: 'food', merchant: '땅스부대찌개 외도점' })]
  renderWithApp(<HomePage />, '/?ym=2026-12')
  await userEvent.click(screen.getByRole('button', { name: /땅스부대찌개 외도점/ }))
  const sheet = screen.getByRole('dialog', { name: '내역 수정' })
  expect(sheet).toHaveTextContent('11,900원')
})

test('card target progress is shown inside the payment method breakdown', () => {
  cardsState.goal = 300000
  try {
    st.txs = [tx({ amount: 120000, category_id: 'food', payment_method: 'card', card_id: 'card1', card_issuer: 'kb' })]
    renderWithApp(<HomePage />, '/?ym=2026-12')
    expect(screen.queryByRole('list', { name: '카드 실적' })).toBeNull()
    const list = screen.getByRole('list', { name: '결제수단별' })
    expect(list).toHaveTextContent('국민카드 1234')
    expect(list).toHaveTextContent('실적 300,000원 중 40%')
    expect(list).toHaveTextContent('180,000원 남음')
    expect(screen.getByRole('progressbar', { name: '국민카드 1234 실적' })).toHaveAttribute('aria-valuenow', '40')
  } finally {
    cardsState.goal = null
  }
})

test('cards without a target show no target line', () => {
  st.txs = [tx({ amount: 120000, category_id: 'food', payment_method: 'card', card_id: 'card1', card_issuer: 'kb' })]
  renderWithApp(<HomePage />, '/?ym=2026-12')
  expect(screen.queryByRole('progressbar', { name: /실적/ })).toBeNull()
  expect(screen.getByRole('list', { name: '결제수단별' })).not.toHaveTextContent('실적')
})

describe('compared with last month', () => {
  beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date('2026-12-21T06:00:00Z')) })
  afterEach(() => { vi.useRealTimers(); st.prev = [] })

  test('says how much less was spent than by this day last month', () => {
    st.txs = [tx({ amount: 150000, category_id: 'food', occurred_at: '2026-12-05T03:00:00Z' })]
    st.prev = [tx({ amount: 200000, category_id: 'food', occurred_at: '2026-11-05T03:00:00Z' })]
    renderWithApp(<HomePage />, '/?ym=2026-12')
    expect(screen.getByText('지난달 이맘때보다 50,000원 덜 썼어요')).toBeInTheDocument()
  })

  test('no line when last month had no spending', () => {
    st.txs = [tx({ amount: 30000, category_id: 'food', occurred_at: '2026-12-03T03:00:00Z' })]
    st.prev = []
    renderWithApp(<HomePage />, '/?ym=2026-12')
    expect(screen.queryByText(/지난달/)).toBeNull()
  })
})
