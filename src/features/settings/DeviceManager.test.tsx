import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { vi } from 'vitest'
import DeviceManager from './DeviceManager'
import { renderWithApp } from '../../test-utils'
import { connectThisPhone, revokeDevice } from '../../data/devices'

const native = vi.hoisted(() => ({ on: false, status: { listenerEnabled: true, batteryOptimizationIgnored: true, connected: false, queued: 0, lastSentAt: null as string | null, revoked: false, lastError: null as string | null } }))
vi.mock('../../native/moaBridge', () => ({
  isNativeApp: () => native.on,
  MoaBridge: { getStatus: vi.fn(async () => native.status) },
}))
vi.mock('../../data/devices', () => ({
  useDevices: () => ({ data: [{ id: 'd1', household_id: 'h1', user_id: 'u-dad', name: '아빠 폰', created_at: '2026-12-15T00:00:00Z', last_seen_at: '2026-12-15T05:30:00Z', revoked_at: null }] }),
  connectThisPhone: vi.fn().mockResolvedValue('d2'),
  disconnectThisPhone: vi.fn().mockResolvedValue(undefined),
  revokeDevice: vi.fn().mockResolvedValue(undefined),
}))

beforeEach(() => { native.on = false; native.status.connected = false })

test('not shown on web: explains the android app instead of a connect button', () => {
  renderWithApp(<DeviceManager />)
  expect(screen.getByText('알림 자동 기록은 안드로이드 moa 앱에서 연결할 수 있어요')).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: '이 폰 알림 연결' })).not.toBeInTheDocument()
})

test('lists connected phones with owner and last receipt (KST)', () => {
  renderWithApp(<DeviceManager />)
  expect(screen.getByText('아빠 폰 · 아빠 · 마지막 수신 2026.12.15 14:30')).toBeInTheDocument()
})

test('revoke asks then disconnects the phone', async () => {
  vi.spyOn(window, 'confirm').mockReturnValue(true)
  renderWithApp(<DeviceManager />)
  await userEvent.click(screen.getByRole('button', { name: '끊기' }))
  expect(window.confirm).toHaveBeenCalledWith('이 폰에서 오는 알림을 더 받지 않을까요?')
  expect(revokeDevice).toHaveBeenCalledWith('d1')
})

test('in the app, connect this phone with default name', async () => {
  native.on = true
  renderWithApp(<DeviceManager />)
  await userEvent.click(await screen.findByRole('button', { name: '이 폰 알림 연결' }))
  expect(connectThisPhone).toHaveBeenCalledWith('h1', '엄마의 폰')
  expect(await screen.findByText('이 폰의 카드 알림이 가계부로 들어와요')).toBeInTheDocument()
})

test('in the app when connected, shows queue status', async () => {
  native.on = true
  native.status.connected = true
  native.status.queued = 2
  renderWithApp(<DeviceManager />)
  expect(await screen.findByText('대기 중 2건 · 마지막 전송 아직 없음')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: '이 폰 연결 해제' })).toBeInTheDocument()
})
