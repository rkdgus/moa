import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { vi } from 'vitest'
import CardManager from './CardManager'
import { createCard, setCardGoal } from '../../data/cards'
import { renderWithApp } from '../../test-utils'

afterEach(() => vi.restoreAllMocks())

vi.mock('../../data/cards', () => ({
  useCards: () => ({ data: [{ id: 'c1', household_id: 'h1', owner_id: 'u-dad', issuer: 'kb', last4: '1234', nickname: '생활비' }] }),
  createCard: vi.fn().mockResolvedValue(undefined),
  deleteCard: vi.fn(),
  setCardGoal: vi.fn().mockResolvedValue(undefined),
}))

test('lists cards with owner', () => {
  renderWithApp(<CardManager />)
  expect(screen.getByText(/국민카드 · 1234 · 생활비/)).toBeInTheDocument()
  expect(screen.getByText('(아빠)')).toBeInTheDocument()
})

test('adds a card with issuer, last4, nickname and owner', async () => {
  renderWithApp(<CardManager />)
  await userEvent.selectOptions(screen.getByLabelText('카드사'), 'samsung')
  await userEvent.type(screen.getByLabelText('끝 4자리'), '5678')
  await userEvent.type(screen.getByLabelText('별칭'), '엄마카드')
  await userEvent.selectOptions(screen.getByLabelText('주인'), 'u-mom')
  await userEvent.click(screen.getByRole('button', { name: '카드 추가' }))
  expect(createCard).toHaveBeenCalledWith('h1', { issuer: 'samsung', last4: '5678', nickname: '엄마카드', ownerId: 'u-mom', monthlyGoal: null })
})

test('rejects last4 that is not 4 digits', async () => {
  renderWithApp(<CardManager />)
  await userEvent.type(screen.getByLabelText('끝 4자리'), '12a')
  expect(screen.getByRole('button', { name: '카드 추가' })).toBeDisabled()
})

test('card without owner is shown as shared', async () => {
  const mod = await import('../../data/cards')
  vi.spyOn(mod, 'useCards').mockReturnValue({ data: [{ id: 'c2', household_id: 'h1', owner_id: null, issuer: 'nh', last4: null, nickname: '농협카드' }] } as never)
  renderWithApp(<CardManager />)
  expect(screen.getByText('(공용 · 알림 받은 사람으로 기록)')).toBeInTheDocument()
})

test('sets a monthly spending target on a card', async () => {
  renderWithApp(<CardManager />)
  await userEvent.click(screen.getByRole('button', { name: '생활비 실적 목표' }))
  await userEvent.type(screen.getByLabelText('실적 목표 (원)'), '300,000')
  await userEvent.click(screen.getByRole('button', { name: '목표 저장' }))
  expect(setCardGoal).toHaveBeenCalledWith('c1', 300000)
})

test('adds a card with a target', async () => {
  renderWithApp(<CardManager />)
  await userEvent.type(screen.getByLabelText('새 카드 실적 목표 (원)'), '500000')
  await userEvent.click(screen.getByRole('button', { name: '카드 추가' }))
  expect(createCard).toHaveBeenCalledWith('h1', expect.objectContaining({ monthlyGoal: 500000 }))
})
