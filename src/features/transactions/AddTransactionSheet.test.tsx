import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { vi } from 'vitest'
import AddTransactionSheet from './AddTransactionSheet'
import { addTransaction } from '../../data/transactions'
import { renderWithApp, cat } from '../../test-utils'

vi.mock('../../data/transactions', () => ({
  addTransaction: vi.fn().mockResolvedValue({}),
  updateTransaction: vi.fn(),
  confirmTransaction: vi.fn().mockResolvedValue(undefined),
  deleteTransaction: vi.fn(),
}))
vi.mock('../../data/categories', () => ({
  useCategories: () => ({ data: [cat('c-food', '식비'), cat('c-cafe', '카페·간식'), cat('c-pay', '급여', 'income')] }),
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
