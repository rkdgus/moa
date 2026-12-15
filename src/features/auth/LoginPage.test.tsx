import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { vi } from 'vitest'
import LoginPage from './LoginPage'
import { renderWithApp } from '../../test-utils'
import { signInWithEmail, verifyEmailCode } from '../../data/household'

vi.mock('../../data/household', () => ({
  signInWithEmail: vi.fn().mockResolvedValue(undefined),
  verifyEmailCode: vi.fn().mockResolvedValue(undefined),
}))

test('in the android app (no link return), the emailed code logs in', async () => {
  renderWithApp(<LoginPage />, '/login')
  await userEvent.type(screen.getByLabelText('이메일'), 'mom@example.com')
  await userEvent.click(screen.getByRole('button', { name: '로그인 링크 받기' }))
  expect(signInWithEmail).toHaveBeenCalledWith('mom@example.com', '/')
  await userEvent.type(await screen.findByLabelText('메일의 로그인 코드'), '123456')
  await userEvent.click(screen.getByRole('button', { name: '코드로 로그인' }))
  expect(verifyEmailCode).toHaveBeenCalledWith('mom@example.com', '123456')
})

test('wrong code shows an error', async () => {
  vi.mocked(verifyEmailCode).mockRejectedValueOnce(new Error('bad'))
  renderWithApp(<LoginPage />, '/login')
  await userEvent.type(screen.getByLabelText('이메일'), 'mom@example.com')
  await userEvent.click(screen.getByRole('button', { name: '로그인 링크 받기' }))
  await userEvent.type(await screen.findByLabelText('메일의 로그인 코드'), '000000')
  await userEvent.click(screen.getByRole('button', { name: '코드로 로그인' }))
  expect(await screen.findByText('코드가 맞지 않거나 만료됐어요. 다시 받아 주세요.')).toBeInTheDocument()
})
