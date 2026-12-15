import { render } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { HouseholdContext, type HouseholdCtx } from './app/HouseholdContext'
import type { Category, Transaction } from './lib/types'

export const testHousehold: HouseholdCtx = {
  householdId: 'h1',
  householdName: '우리집',
  userId: 'u-mom',
  members: [
    { household_id: 'h1', user_id: 'u-mom', role: 'owner', display_name: '엄마' },
    { household_id: 'h1', user_id: 'u-dad', role: 'member', display_name: '아빠' },
  ],
}

export function renderWithApp(ui: ReactNode, path = '/') {
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <HouseholdContext.Provider value={testHousehold}>
        <MemoryRouter initialEntries={[path]}>{ui}</MemoryRouter>
      </HouseholdContext.Provider>
    </QueryClientProvider>,
  )
}

export const cat = (id: string, name: string, type: 'income' | 'expense' = 'expense'): Category => ({
  id, household_id: 'h1', name, type, icon: null, color: null, sort_order: 0,
})

export const tx = (p: Partial<Transaction>): Transaction => ({
  id: Math.random().toString(36).slice(2),
  household_id: 'h1',
  occurred_at: '2026-12-10T03:00:00Z',
  amount: 10000,
  type: 'expense',
  category_id: null,
  memo: null,
  merchant: null,
  author_id: 'u-mom',
  source: 'manual',
  status: 'confirmed',
  created_at: '2026-12-10T03:00:00Z',
  updated_at: '2026-12-10T03:00:00Z',
  ...p,
})
