import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { vi } from 'vitest'
import PasswordSetting from './PasswordSetting'
import { renderWithApp } from '../../test-utils'
import { setPassword } from '../../data/household'

vi.mock('../../data/household', () => ({ setPassword: vi.fn().mockResolvedValue(undefined) }))

test('saves a password of 8+ characters', async () => {
  renderWithApp(<PasswordSetting />)
  await userEvent.type(screen.getByLabelText('새 비밀번호 (8자 이상)'), 'secret123')
  await userEvent.click(screen.getByRole('button', { name: '비밀번호 저장' }))
  expect(setPassword).toHaveBeenCalledWith('secret123')
  expect(await screen.findByText('저장했어요. moa 앱에서는 이메일과 이 비밀번호로 로그인하세요.')).toBeInTheDocument()
})

test('too short is refused before saving', async () => {
  renderWithApp(<PasswordSetting />)
  await userEvent.type(screen.getByLabelText('새 비밀번호 (8자 이상)'), 'short')
  expect(screen.getByRole('button', { name: '비밀번호 저장' })).toBeDisabled()
})

test('server error is shown', async () => {
  vi.mocked(setPassword).mockRejectedValueOnce(new Error('x'))
  renderWithApp(<PasswordSetting />)
  await userEvent.type(screen.getByLabelText('새 비밀번호 (8자 이상)'), 'secret123')
  await userEvent.click(screen.getByRole('button', { name: '비밀번호 저장' }))
  expect(await screen.findByText('저장하지 못했어요. 메일 링크로 다시 로그인한 뒤 해 보세요.')).toBeInTheDocument()
})
