import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { vi } from 'vitest'
import LoginPage from './LoginPage'
import { renderWithApp } from '../../test-utils'
import { signInWithEmail, signInWithPassword } from '../../data/household'

const native = vi.hoisted(() => ({ on: false }))
vi.mock('../../native/moaBridge', () => ({ isNativeApp: () => native.on }))
vi.mock('../../data/household', () => ({
  signInWithEmail: vi.fn().mockResolvedValue(undefined),
  signInWithPassword: vi.fn().mockResolvedValue(undefined),
}))

beforeEach(() => { native.on = false })

test('browser: magic link by default', async () => {
  renderWithApp(<LoginPage />, '/login')
  await userEvent.type(screen.getByLabelText('이메일'), 'mom@example.com')
  await userEvent.click(screen.getByRole('button', { name: '로그인 링크 받기' }))
  expect(signInWithEmail).toHaveBeenCalledWith('mom@example.com', '/')
  expect(await screen.findByText(/메일함을 확인해 주세요/)).toBeInTheDocument()
})

test('android app: password login by default', async () => {
  native.on = true
  renderWithApp(<LoginPage />, '/login')
  await userEvent.type(screen.getByLabelText('이메일'), 'mom@example.com')
  await userEvent.type(screen.getByLabelText('비밀번호'), 'secret123')
  await userEvent.click(screen.getByRole('button', { name: '비밀번호로 로그인' }))
  expect(signInWithPassword).toHaveBeenCalledWith('mom@example.com', 'secret123')
})

test('can switch to password in the browser too, and wrong password explains what to do', async () => {
  vi.mocked(signInWithPassword).mockRejectedValueOnce(new Error('Invalid login credentials'))
  renderWithApp(<LoginPage />, '/login')
  await userEvent.click(screen.getByRole('button', { name: '비밀번호로 로그인하기' }))
  await userEvent.type(screen.getByLabelText('이메일'), 'mom@example.com')
  await userEvent.type(screen.getByLabelText('비밀번호'), 'wrong')
  await userEvent.click(screen.getByRole('button', { name: '비밀번호로 로그인' }))
  expect(await screen.findByText('이메일이나 비밀번호가 맞지 않아요. 비밀번호는 웹에서 메일 링크로 로그인한 뒤 설정 → 비밀번호에서 정할 수 있어요.')).toBeInTheDocument()
})

test('after sending the link, going back shows email + password login', async () => {
  renderWithApp(<LoginPage />, '/login')
  await userEvent.type(screen.getByLabelText('이메일'), 'mom@example.com')
  await userEvent.click(screen.getByRole('button', { name: '로그인 링크 받기' }))
  await userEvent.click(await screen.findByRole('button', { name: '처음 화면으로' }))
  expect(screen.getByLabelText('이메일')).toHaveValue('mom@example.com')
  expect(screen.getByLabelText('비밀번호')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: '비밀번호로 로그인' })).toBeInTheDocument()
})
