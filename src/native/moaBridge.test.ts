import { vi } from 'vitest'

const rpc = vi.hoisted(() => vi.fn())
const connect = vi.hoisted(() => vi.fn().mockResolvedValue(undefined))
vi.mock('../lib/supabase', () => ({ supabase: { rpc } }))
vi.mock('@capacitor/core', async (orig) => {
  const real = await orig<typeof import('@capacitor/core')>()
  return { ...real, registerPlugin: () => ({ connect }) }
})

test('browser is not the native app', async () => {
  const { isNativeApp } = await import('./moaBridge')
  expect(isNativeApp()).toBe(false)
})

test('connectThisPhone registers a device and hands the key to the phone', async () => {
  rpc.mockResolvedValue({ data: [{ device_id: 'd1', device_key: 'k'.repeat(64) }], error: null })
  const { connectThisPhone } = await import('../data/devices')
  await expect(connectThisPhone('h1', '엄마의 폰')).resolves.toBe('d1')
  expect(rpc).toHaveBeenCalledWith('register_device', { p_household_id: 'h1', p_name: '엄마의 폰' })
  expect(connect).toHaveBeenCalledWith(expect.objectContaining({ deviceKey: 'k'.repeat(64) }))
  expect(localStorage.getItem('moa.deviceId')).toBe('d1')
})
