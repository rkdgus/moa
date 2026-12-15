import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { vi } from 'vitest'
import BudgetPage from './BudgetPage'
import { copyBudgetsFromPreviousMonth } from '../../data/budgets'
import { renderWithApp, cat, tx } from '../../test-utils'

const st = vi.hoisted(() => ({ budgets: [] as unknown[] }))
vi.mock('../../data/budgets', () => ({
  useBudgets: () => ({ data: st.budgets, isLoading: false }),
  upsertBudget: vi.fn(),
  copyBudgetsFromPreviousMonth: vi.fn().mockResolvedValue(3),
}))
vi.mock('../../data/transactions', () => ({
  useTransactions: () => ({ data: [tx({ category_id: 'food', amount: 120000 })], isLoading: false }),
}))
vi.mock('../../data/categories', () => ({ useCategories: () => ({ data: [cat('food', '식비'), cat('cafe', '카페')] }) }))

test('budget page shows copy-previous button when month empty', async () => {
  st.budgets = []
  renderWithApp(<BudgetPage />, '/budgets?ym=2026-12')
  await userEvent.click(screen.getByRole('button', { name: '지난달 예산 가져오기' }))
  expect(copyBudgetsFromPreviousMonth).toHaveBeenCalledWith('h1', '2026-12')
})

test('budget page shows over-budget amount', () => {
  st.budgets = [{ id: 'b', household_id: 'h1', year_month: '2026-12', category_id: 'food', amount: 100000 }]
  renderWithApp(<BudgetPage />, '/budgets?ym=2026-12')
  expect(screen.queryByRole('button', { name: '지난달 예산 가져오기' })).toBeNull()
  expect(screen.getAllByText('20,000원 초과')).toHaveLength(2) // 전체 + 식비
})

test('budget save failure shows an error', async () => {
  const { upsertBudget } = await import('../../data/budgets')
  vi.mocked(upsertBudget).mockRejectedValue(new Error('network'))
  st.budgets = []
  renderWithApp(<BudgetPage />, '/budgets?ym=2026-12')
  await userEvent.click(screen.getByRole('button', { name: /카페/ }))
  await userEvent.type(screen.getByLabelText('예산 금액'), '50000')
  await userEvent.click(screen.getByRole('button', { name: '저장' }))
  expect(await screen.findByText('저장하지 못했어요. 다시 시도해 주세요.')).toBeInTheDocument()
})
