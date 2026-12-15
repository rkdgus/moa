import { budgetProgress, summarizeBudgets } from './budget'
import { cat, tx } from '../test-utils'

test('budgetProgress thresholds', () => {
  expect(budgetProgress(100000, 79999).level).toBe('ok')
  expect(budgetProgress(100000, 80000).level).toBe('warn')
  expect(budgetProgress(100000, 100000).level).toBe('warn')
  expect(budgetProgress(100000, 100001)).toEqual({ ratio: 1.00001, level: 'over', remaining: -1 })
})

test('budgetProgress zero and missing budget', () => {
  expect(budgetProgress(0, 5000).level).toBe('over')
  expect(budgetProgress(0, 0)).toEqual({ ratio: null, level: 'ok', remaining: 0 })
  expect(budgetProgress(null, 5000)).toEqual({ ratio: null, level: 'none', remaining: null })
})

test('summarizeBudgets counts pending expenses and ignores income', () => {
  const cats = [cat('food', '식비'), cat('cafe', '카페'), cat('pay', '급여', 'income')]
  const budgets = [{ id: 'b1', household_id: 'h1', year_month: '2026-12', category_id: 'food', amount: 100000 }]
  const txs = [
    tx({ category_id: 'food', amount: 50000 }),
    tx({ category_id: 'food', amount: 40000, status: 'pending' }),
    tx({ category_id: 'pay', amount: 3000000, type: 'income' }),
    tx({ category_id: 'cafe', amount: 5000 }),
  ]
  const rows = summarizeBudgets(budgets, txs, cats)
  expect(rows.map((r) => [r.category.id, r.budget, r.spent, r.progress.level])).toEqual([
    ['food', 100000, 90000, 'warn'],
    ['cafe', null, 5000, 'none'],
  ])
})

test('summarizeBudgets skips null amounts', () => {
  const rows = summarizeBudgets([], [tx({ category_id: 'food', amount: null, status: 'pending' }), tx({ category_id: 'food', amount: 500 })], [cat('food', '식비')])
  expect(rows[0].spent).toBe(500)
})
