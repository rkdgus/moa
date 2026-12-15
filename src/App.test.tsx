import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { vi } from 'vitest'
import { AppRoutes } from './App'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

const state = vi.hoisted(() => ({
  session: null as null | { user: { id: string } },
  household: null as null | { id: string; name: string },
}))

vi.mock('./data/household', () => ({
  useSession: () => ({ session: state.session, loading: false }),
  useCurrentHousehold: () => ({ household: state.household, members: [], loading: false }),
  createHousehold: vi.fn(),
  acceptInvite: vi.fn(),
  createInviteLink: vi.fn(),
  SessionProvider: ({ children }: { children: React.ReactNode }) => children,
}))
vi.mock('./features/home/HomePage', () => ({ default: () => <div>HOME</div> }))
vi.mock('./app/useNotificationProcessor', () => ({ useNotificationProcessor: () => async () => {} }))

function renderAt(path: string) {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={[path]}>
        <AppRoutes />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

test('redirects to /login when signed out', () => {
  state.session = null
  renderAt('/')
  expect(screen.getByRole('button', { name: '로그인 링크 받기' })).toBeInTheDocument()
})

test('redirects to /onboarding when signed in without household', () => {
  state.session = { user: { id: 'u1' } }
  state.household = null
  renderAt('/')
  expect(screen.getByRole('heading', { name: '가계부 만들기' })).toBeInTheDocument()
})

test('shows home when signed in with household', () => {
  state.session = { user: { id: 'u1' } }
  state.household = { id: 'h1', name: '우리집' }
  renderAt('/')
  expect(screen.getByText('HOME')).toBeInTheDocument()
})

test('invite link stays reachable without household', () => {
  state.session = { user: { id: 'u1' } }
  state.household = null
  renderAt('/invite/tok123')
  expect(screen.getByRole('heading', { name: '가계부 초대' })).toBeInTheDocument()
})
