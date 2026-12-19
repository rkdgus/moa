import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { vi } from 'vitest'
import AddTransactionSheet from './AddTransactionSheet'
import { addTransaction, confirmTransaction } from '../../data/transactions'
import { renderWithApp, cat, tx } from '../../test-utils'

vi.mock('../../data/transactions', () => ({
  addTransaction: vi.fn().mockResolvedValue({}),
  updateTransaction: vi.fn(),
  confirmTransaction: vi.fn().mockResolvedValue(undefined),
  deleteTransaction: vi.fn(),
}))
vi.mock('../../data/categories', () => ({
  useCategories: () => ({ data: [cat('c-food', '식비'), cat('c-cafe', '카페·간식'), cat('c-pay', '급여', 'income')] }),
}))

vi.mock('../../data/cards', () => ({
  useCards: () => ({ data: [{ id: 'card1', household_id: 'h1', owner_id: 'u-mom', issuer: 'kb', last4: '1234', nickname: null }] }),
}))

async function typeAmount(digits: string) {
  for (const d of digits) await userEvent.click(screen.getByRole('button', { name: d }))
}

test('save disabled until valid amount and category', async () => {
  renderWithApp(<AddTransactionSheet onClose={() => {}} />)
  const save = screen.getByRole('button', { name: '저장' })
  expect(save).toBeDisabled()
  await typeAmount('5')
  expect(save).toBeDisabled()
  await userEvent.click(screen.getByRole('button', { name: /식비/ }))
  expect(save).toBeEnabled()
})

test('saves expense with parsed amount', async () => {
  const onClose = vi.fn()
  renderWithApp(<AddTransactionSheet onClose={onClose} />)
  await typeAmount('12000')
  expect(screen.getByText('12,000원')).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: /식비/ }))
  await userEvent.type(screen.getByLabelText('메모'), '점심')
  await userEvent.click(screen.getByRole('button', { name: '저장' }))
  expect(addTransaction).toHaveBeenCalledWith(
    expect.objectContaining({ householdId: 'h1', type: 'expense', amount: 12000, categoryId: 'c-food', memo: '점심' }),
  )
  expect(onClose).toHaveBeenCalled()
})

test('switching to income shows only income categories', async () => {
  renderWithApp(<AddTransactionSheet onClose={() => {}} />)
  expect(screen.queryByRole('button', { name: /급여/ })).toBeNull()
  await userEvent.click(screen.getByRole('button', { name: '수입' }))
  expect(screen.getByRole('button', { name: /급여/ })).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /식비/ })).toBeNull()
})

test('backspace removes last digit', async () => {
  renderWithApp(<AddTransactionSheet onClose={() => {}} />)
  await typeAmount('123')
  await userEvent.click(screen.getByRole('button', { name: '지우기' }))
  expect(screen.getByText('12원')).toBeInTheDocument()
})

test('pending row without amount needs amount, then confirms via confirmTransaction', async () => {
  const { confirmTransaction } = await import('../../data/transactions')
  const { tx } = await import('../../test-utils')
  const t = tx({ id: 'p1', amount: null, status: 'pending', source: 'notification', merchant: 'NETFLIX.COM', memo: 'USD 12.99', category_id: 'c-food' })
  renderWithApp(<AddTransactionSheet onClose={() => {}} initial={t} />)
  expect(screen.getByText('카드 알림으로 들어온 내역이에요 · NETFLIX.COM')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: '확인' })).toBeDisabled()
  await typeAmount('17000')
  await userEvent.click(screen.getByRole('button', { name: '확인' }))
  expect(confirmTransaction).toHaveBeenCalledWith(t, expect.objectContaining({ amount: 17000, category_id: 'c-food', type: 'expense' }))
})

test('new expense defaults to cash', async () => {
  vi.mocked(addTransaction).mockClear()
  renderWithApp(<AddTransactionSheet onClose={vi.fn()} />)
  await typeAmount('5000')
  await userEvent.click(screen.getByRole('button', { name: /식비/ }))
  expect(screen.getByRole('button', { name: '현금' })).toHaveAttribute('aria-pressed', 'true')
  await userEvent.click(screen.getByRole('button', { name: '저장' }))
  expect(addTransaction).toHaveBeenCalledWith(expect.objectContaining({ paymentMethod: 'cash', cardId: null }))
})

test('saves card payment', async () => {
  vi.mocked(addTransaction).mockClear()
  renderWithApp(<AddTransactionSheet onClose={vi.fn()} />)
  await typeAmount('5000')
  await userEvent.click(screen.getByRole('button', { name: /식비/ }))
  await userEvent.click(screen.getByRole('button', { name: '국민카드 1234' }))
  await userEvent.click(screen.getByRole('button', { name: '저장' }))
  expect(addTransaction).toHaveBeenCalledWith(expect.objectContaining({ paymentMethod: 'card', cardId: 'card1', cardIssuer: 'kb' }))
})

test('income hides payment method', async () => {
  vi.mocked(addTransaction).mockClear()
  renderWithApp(<AddTransactionSheet onClose={vi.fn()} />)
  await userEvent.click(screen.getByRole('button', { name: '수입' }))
  expect(screen.queryByRole('group', { name: '결제수단' })).not.toBeInTheDocument()
  await typeAmount('5000')
  await userEvent.click(screen.getByRole('button', { name: /급여/ }))
  await userEvent.click(screen.getByRole('button', { name: '저장' }))
  expect(addTransaction).toHaveBeenCalledWith(expect.objectContaining({ paymentMethod: null, cardId: null }))
})

test('editing keeps stored method', async () => {
  const t = { id: 't1', household_id: 'h1', occurred_at: '2026-12-10T03:00:00Z', amount: 3000, type: 'expense' as const, category_id: 'c-food', memo: null, merchant: null, author_id: 'u-mom', source: 'manual' as const, status: 'confirmed' as const, created_at: '', updated_at: '', payment_method: null }
  const { unmount } = renderWithApp(<AddTransactionSheet onClose={vi.fn()} initial={t} />)
  expect(screen.getByRole('button', { name: '현금' })).toHaveAttribute('aria-pressed', 'false')
  await userEvent.click(screen.getByRole('button', { name: '저장' }))
  expect(confirmTransaction).toHaveBeenCalledWith(t, expect.objectContaining({ payment_method: null, card_id: null }))
  unmount()
  renderWithApp(<AddTransactionSheet onClose={vi.fn()} initial={{ ...t, payment_method: 'card', card_id: 'card1', card_issuer: 'kb' }} />)
  expect(screen.getByRole('button', { name: '국민카드 1234' })).toHaveAttribute('aria-pressed', 'true')
})

test('confirming a notification row never touches its card fields', async () => {
  const t = tx({ type: 'income', amount: 12000, source: 'notification', status: 'pending', card_id: 'card1', card_issuer: 'kb', payment_method: 'card' })
  renderWithApp(<AddTransactionSheet initial={t} onClose={() => {}} />)
  expect(screen.queryByRole('group', { name: '결제수단' })).toBeNull()
  await userEvent.click(screen.getByRole('button', { name: /지출/ }))
  expect(screen.queryByRole('group', { name: '결제수단' })).toBeNull()
  await userEvent.click(screen.getByRole('button', { name: /수입/ }))
  await userEvent.click(screen.getByRole('button', { name: /급여/ }))
  await userEvent.click(screen.getByRole('button', { name: '확인' }))
  const patch = vi.mocked(confirmTransaction).mock.calls.at(-1)![1]
  expect(patch).not.toHaveProperty('payment_method')
  expect(patch).not.toHaveProperty('card_id')
  expect(patch).not.toHaveProperty('card_issuer')
})

test('android back button closes the sheet', async () => {
  const { handleBack } = await import('../../native/backHandler')
  const onClose = vi.fn()
  renderWithApp(<AddTransactionSheet onClose={onClose} />)
  expect(handleBack()).toBe(true)
  expect(onClose).toHaveBeenCalled()
})

test('shows a spinner on the button while the edit is being saved', async () => {
  let finish!: () => void
  vi.mocked(confirmTransaction).mockImplementationOnce(() => new Promise<never>((r) => { finish = r as () => void }))
  const onClose = vi.fn()
  renderWithApp(<AddTransactionSheet onClose={onClose} initial={tx({ id: 't1', amount: 5000, category_id: 'c-food', memo: '점심' })} />)
  await userEvent.clear(screen.getByLabelText('메모'))
  await userEvent.type(screen.getByLabelText('메모'), '저녁')
  await userEvent.click(screen.getByRole('button', { name: '저장' }))
  const saving = screen.getByRole('button', { name: '저장 중' })
  expect(saving).toBeDisabled()
  expect(saving.querySelector('.animate-spin')).not.toBeNull()
  expect(screen.getByRole('button', { name: '취소' })).toBeDisabled()
  finish()
  await vi.waitFor(() => expect(onClose).toHaveBeenCalled())
})
