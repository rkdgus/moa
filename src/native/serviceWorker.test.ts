import { vi } from 'vitest'

const native = vi.hoisted(() => ({ on: false }))
const registerSW = vi.hoisted(() => vi.fn())
vi.mock('./moaBridge', () => ({ isNativeApp: () => native.on }))
vi.mock('virtual:pwa-register', () => ({ registerSW }))

import { registerServiceWorker } from './serviceWorker'

test('browser registers the offline service worker', async () => {
  native.on = false
  await registerServiceWorker()
  expect(registerSW).toHaveBeenCalledWith({ immediate: true })
})

test('android app does not (cached pages would lose the native bridge)', async () => {
  registerSW.mockClear()
  native.on = true
  await registerServiceWorker()
  expect(registerSW).not.toHaveBeenCalled()
})
