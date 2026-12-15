import type { Budget, Category, Transaction } from './types'

export type BudgetLevel = 'ok' | 'warn' | 'over' | 'none'

export const WARN_RATIO = 0.8

export function budgetProgress(budget: number | null, spent: number): { ratio: number | null; level: BudgetLevel; remaining: number | null } {
  if (budget === null) return { ratio: null, level: 'none', remaining: null }
  const remaining = budget - spent
  if (budget === 0) return { ratio: null, level: spent > 0 ? 'over' : 'ok', remaining }
  const ratio = spent / budget
  const level: BudgetLevel = ratio > 1 ? 'over' : ratio >= WARN_RATIO ? 'warn' : 'ok'
  return { ratio, level, remaining }
}

export interface BudgetRow {
  category: Category
  budget: number | null
  spent: number
  progress: ReturnType<typeof budgetProgress>
}

/** 예산이 있거나 지출이 있는 지출 카테고리. 예산 있는 것 먼저(카테고리 순서), 나머지는 지출 많은 순. pending 포함. */
export function summarizeBudgets(budgets: Budget[], txs: Transaction[], categories: Category[]): BudgetRow[] {
  const spentBy = new Map<string, number>()
  for (const t of txs) {
    if (t.type !== 'expense' || !t.category_id || t.amount === null) continue
    spentBy.set(t.category_id, (spentBy.get(t.category_id) ?? 0) + t.amount)
  }
  const budgetBy = new Map(budgets.map((b) => [b.category_id, b.amount]))
  const rows = categories
    .filter((c) => c.type === 'expense' && (budgetBy.has(c.id) || spentBy.has(c.id)))
    .map((c) => {
      const budget = budgetBy.get(c.id) ?? null
      const spent = spentBy.get(c.id) ?? 0
      return { category: c, budget, spent, progress: budgetProgress(budget, spent) }
    })
  const withBudget = rows.filter((r) => r.budget !== null)
  const without = rows.filter((r) => r.budget === null).sort((a, b) => b.spent - a.spent)
  return [...withBudget, ...without]
}
