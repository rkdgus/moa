import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { vi } from 'vitest'
import NativeSetupBanner from './NativeSetupBanner'
import { renderWithApp } from '../test-utils'
import { MoaBridge } from '../native/moaBridge'

const native = vi.hoisted(() => ({ on: true, status: { listenerEnabled: false, batteryOptimizationIgnored: false, connected: false, queued: 0, lastSentAt: null, revoked: false, lastError: null as string | null } }))
vi.mock('../native/moaBridge', () => ({
  isNativeApp: () => native.on,
  MoaBridge: {
    getStatus: vi.fn(async () => native.status),
    openListenerSettings: vi.fn().mockResolvedValue(undefined),
    requestIgnoreBatteryOptimization: vi.fn().mockResolvedValue(undefined),
  },
}))

test('not shown on web', () => {
  native.on = false
  const { container } = renderWithApp(<NativeSetupBanner />)
  expect(container).toBeEmptyDOMElement()
  native.on = true
})

test('permission off: asks to allow notification access', async () => {
  renderWithApp(<NativeSetupBanner />)
  expect(await screen.findByText('카드·은행 알림을 읽으려면 알림 접근을 허용해 주세요')).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: '허용하러 가기' }))
  expect(MoaBridge.openListenerSettings).toHaveBeenCalled()
})

test('allowed but not connected / battery: next steps', async () => {
  native.status.listenerEnabled = true
  renderWithApp(<NativeSetupBanner />)
  expect(await screen.findByText('설정에서 이 폰 알림을 연결해 주세요')).toBeInTheDocument()
  expect(screen.getByRole('link', { name: '연결하기' })).toHaveAttribute('href', '/settings')
  expect(screen.getByText('알림이 빠지지 않게 배터리 최적화에서 빼 주세요')).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: '설정 열기' }))
  expect(MoaBridge.requestIgnoreBatteryOptimization).toHaveBeenCalled()
})

test('everything set: nothing shown', async () => {
  Object.assign(native.status, { listenerEnabled: true, connected: true, batteryOptimizationIgnored: true })
  const { container } = renderWithApp(<NativeSetupBanner />)
  await Promise.resolve()
  expect(container).toBeEmptyDOMElement()
})

test('revoked phone is told to reconnect, with queued count kept', async () => {
  Object.assign(native.status, { listenerEnabled: true, connected: false, batteryOptimizationIgnored: true, revoked: true, queued: 3 })
  renderWithApp(<NativeSetupBanner />)
  expect(await screen.findByText('이 폰 연결이 끊겼어요. 다시 연결하면 쌓인 알림 3건을 보내요')).toBeInTheDocument()
  expect(screen.getByRole('link', { name: '다시 연결' })).toHaveAttribute('href', '/settings')
})
