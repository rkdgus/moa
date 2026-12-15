import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { vi } from 'vitest'
import OnboardingPage from './OnboardingPage'
import InvitePage from './InvitePage'
import { createHousehold, acceptInvite } from '../../data/household'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

vi.mock('../../data/household', () => ({
  createHousehold: vi.fn().mockResolvedValue('h1'),
  acceptInvite: vi.fn(),
}))

function wrap(ui: React.ReactNode, path = '/') {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/" element={ui} />
          <Route path="/invite/:token" element={ui} />
          <Route path="/home" element={<div>HOME</div>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

test('onboarding submits household name and display name', async () => {
  wrap(<OnboardingPage onDone="/home" />)
  await userEvent.type(screen.getByLabelText('가계부 이름'), '우리집')
  await userEvent.type(screen.getByLabelText('내 이름'), '아빠')
  await userEvent.click(screen.getByRole('button', { name: '만들기' }))
  expect(createHousehold).toHaveBeenCalledWith('우리집', '아빠')
  expect(await screen.findByText('HOME')).toBeInTheDocument()
})

test('invite page accepts token', async () => {
  vi.mocked(acceptInvite).mockResolvedValue('h1')
  wrap(<InvitePage onDone="/home" />, '/invite/tok123')
  await userEvent.type(screen.getByLabelText('내 이름'), '엄마')
  await userEvent.click(screen.getByRole('button', { name: '참여하기' }))
  expect(acceptInvite).toHaveBeenCalledWith('tok123', '엄마')
  expect(await screen.findByText('HOME')).toBeInTheDocument()
})

test('invite page shows error for invalid invite', async () => {
  vi.mocked(acceptInvite).mockRejectedValue(new Error('invalid_invite'))
  wrap(<InvitePage onDone="/home" />, '/invite/bad')
  await userEvent.type(screen.getByLabelText('내 이름'), '엄마')
  await userEvent.click(screen.getByRole('button', { name: '참여하기' }))
  expect(await screen.findByText('초대 링크가 만료되었거나 이미 사용되었어요')).toBeInTheDocument()
})
