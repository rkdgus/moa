import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { vi } from 'vitest'
import RecurringManager from './RecurringManager'
import { createRecurring, deleteRecurring, setRecurringActive } from '../../data/recurring'
import { renderWithApp, cat } from '../../test-utils'

const st = vi.hoisted(() => ({ rules: [] as unknown[] }))
vi.mock('../../data/recurring', () => ({
  useRecurring: () => ({ data: st.rules }),
  createRecurring: vi.fn().mockResolvedValue(undefined),
  deleteRecurring: vi.fn().mockResolvedValue(undefined),
  setRecurringActive: vi.fn().mockResolvedValue(undefined),
}))
vi.mock('../../data/categories', () => ({ useCategories: () => ({ data: [cat('c-life', '주거·통신'), cat('c-pay', '급여', 'income')] }) }))
vi.mock('../../data/cards', () => ({ useCards: () => ({ data: [{ id: 'k1', household_id: 'h1', owner_id: 'u-mom', issuer: 'kb', last4: '1234', nickname: null }] }) }))

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-21T06:00:00Z'))
  st.rules = []
})
afterEach(() => vi.useRealTimers())

test('adds a fixed expense; a day already passed this month starts next month', async () => {
  renderWithApp(<RecurringManager />)
  await userEvent.type(screen.getByLabelText('이름'), '관리비')
  await userEvent.type(screen.getByLabelText('금액 (원)'), '150,000')
  await userEvent.selectOptions(screen.getByLabelText('매월 날짜'), '20')
  await userEvent.selectOptions(screen.getByLabelText('카테고리'), 'c-life')
  await userEvent.selectOptions(screen.getByLabelText('결제수단'), 'bank')
  await userEvent.click(screen.getByLabelText('매달 금액이 달라요 (확인할 결제로 넣기)'))
  await userEvent.click(screen.getByRole('button', { name: '고정지출 추가' }))
  expect(createRecurring).toHaveBeenCalledWith({
    household_id: 'h1', name: '관리비', amount: 150000, day_of_month: 20, category_id: 'c-life',
    payment_method: 'bank', card_id: null, needs_confirm: true, start_ym: '2027-01',
  })
})

test('a card can be chosen as the payment method', async () => {
  renderWithApp(<RecurringManager />)
  await userEvent.type(screen.getByLabelText('이름'), '넷플릭스')
  await userEvent.type(screen.getByLabelText('금액 (원)'), '17000')
  await userEvent.selectOptions(screen.getByLabelText('매월 날짜'), '25')
  await userEvent.selectOptions(screen.getByLabelText('결제수단'), 'card:k1')
  await userEvent.click(screen.getByRole('button', { name: '고정지출 추가' }))
  expect(createRecurring).toHaveBeenCalledWith(expect.objectContaining({ payment_method: 'card', card_id: 'k1', start_ym: '2026-12', needs_confirm: false }))
})

test('lists fixed expenses with the next date; pause and delete', async () => {
  st.rules = [{ id: 'r1', household_id: 'h1', name: '관리비', amount: 150000, category_id: 'c-life', day_of_month: 20, payment_method: 'bank', card_id: null, needs_confirm: false, start_ym: '2026-12', active: true }]
  vi.spyOn(window, 'confirm').mockReturnValue(true)
  renderWithApp(<RecurringManager />)
  const item = screen.getByRole('listitem')
  expect(item).toHaveTextContent('관리비')
  expect(item).toHaveTextContent('150,000원 · 매월 20일')
  expect(item).toHaveTextContent('다음 1월 20일')
  await userEvent.click(screen.getByRole('button', { name: '관리비 멈추기' }))
  expect(setRecurringActive).toHaveBeenCalledWith('r1', false)
  await userEvent.click(screen.getByRole('button', { name: '관리비 삭제' }))
  expect(deleteRecurring).toHaveBeenCalledWith('r1')
})
