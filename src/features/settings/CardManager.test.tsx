import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { vi } from 'vitest'
import CardManager from './CardManager'
import { createCard } from '../../data/cards'
import { renderWithApp } from '../../test-utils'

vi.mock('../../data/cards', () => ({
  useCards: () => ({ data: [{ id: 'c1', household_id: 'h1', owner_id: 'u-dad', issuer: 'kb', last4: '1234', nickname: '생활비' }] }),
  createCard: vi.fn().mockResolvedValue(undefined),
  deleteCard: vi.fn(),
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
  expect(createCard).toHaveBeenCalledWith('h1', { issuer: 'samsung', last4: '5678', nickname: '엄마카드', ownerId: 'u-mom' })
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
