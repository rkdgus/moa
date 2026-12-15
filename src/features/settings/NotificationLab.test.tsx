import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { vi } from 'vitest'
import NotificationLab from './NotificationLab'
import { ingestNotification, processNotifications, listRecentRawNotifications } from '../../data/notifications'
import { renderWithApp } from '../../test-utils'

vi.mock('../../data/notifications', () => ({
  ingestNotification: vi.fn().mockResolvedValue('r1'),
  processNotifications: vi.fn().mockResolvedValue({ processed: 1 }),
  listRecentRawNotifications: vi.fn().mockResolvedValue([]),
}))

test('pasted notification is ingested, processed and result shown', async () => {
  vi.mocked(listRecentRawNotifications).mockResolvedValue([
    { id: 'r1', package_name: 'com.kakao.talk', title: 'KB국민카드', body: 'x', posted_at: '2026-12-15T05:30:00Z', status: 'parsed', parse_error: null, transaction_id: 't1' },
  ])
  renderWithApp(<NotificationLab />)
  await userEvent.selectOptions(screen.getByLabelText('받은 앱'), 'com.kakao.talk')
  await userEvent.type(screen.getByLabelText('제목'), 'KB국민카드')
  await userEvent.type(screen.getByLabelText('알림 내용'), 'KB국민카드1234승인 12,000원')
  await userEvent.click(screen.getByRole('button', { name: '시험하기' }))
  expect(ingestNotification).toHaveBeenCalledWith('h1', 'com.kakao.talk', 'KB국민카드', 'KB국민카드1234승인 12,000원', expect.any(String))
  expect(processNotifications).toHaveBeenCalledWith('h1')
  expect(await screen.findByText('내역을 만들었어요. 확인 필요 목록에서 볼 수 있어요.')).toBeInTheDocument()
})

test('ignored result explains why', async () => {
  vi.mocked(listRecentRawNotifications).mockResolvedValue([
    { id: 'r1', package_name: 'com.kakao.talk', title: '엄마', body: 'x', posted_at: '2026-12-15T05:30:00Z', status: 'ignored', parse_error: '카드사 알림이 아님', transaction_id: null },
  ])
  renderWithApp(<NotificationLab />)
  await userEvent.type(screen.getByLabelText('알림 내용'), '저녁 뭐 먹어?')
  await userEvent.click(screen.getByRole('button', { name: '시험하기' }))
  expect(await screen.findByText('결제 알림으로 보지 않았어요 (카드사 알림이 아님)')).toBeInTheDocument()
})
