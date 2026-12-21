import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { vi } from 'vitest'
import type { ReactNode } from 'react'
import { HouseholdContext } from './HouseholdContext'
import { testHousehold } from '../test-utils'
import { processNotifications } from '../data/notifications'
import { useNotificationProcessor } from './useNotificationProcessor'
import { materializeRecurring } from '../data/recurring'

vi.mock('../data/notifications', () => ({ processNotifications: vi.fn() }))
vi.mock('../data/recurring', () => ({ materializeRecurring: vi.fn().mockResolvedValue(0) }))

function wrapper(qc: QueryClient) {
  return ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={qc}>
      <HouseholdContext.Provider value={testHousehold}>{children}</HouseholdContext.Provider>
    </QueryClientProvider>
  )
}

test('processes on mount and refreshes transactions when something was processed', async () => {
  vi.mocked(processNotifications).mockResolvedValue({ processed: 2 })
  const qc = new QueryClient()
  const spy = vi.spyOn(qc, 'invalidateQueries')
  renderHook(() => useNotificationProcessor(), { wrapper: wrapper(qc) })
  await waitFor(() => expect(processNotifications).toHaveBeenCalledWith('h1'))
  await waitFor(() => expect(spy).toHaveBeenCalledWith({ queryKey: ['tx'] }))
})

test('processes again when the window regains focus, not concurrently', async () => {
  vi.mocked(processNotifications).mockClear()
  let release!: () => void
  vi.mocked(processNotifications).mockImplementation(() => new Promise((r) => { release = () => r({ processed: 0 }) }))
  renderHook(() => useNotificationProcessor(), { wrapper: wrapper(new QueryClient()) })
  await waitFor(() => expect(processNotifications).toHaveBeenCalledTimes(1))
  window.dispatchEvent(new Event('focus'))
  expect(processNotifications).toHaveBeenCalledTimes(1)
  release()
  await new Promise((r) => setTimeout(r, 0))
  window.dispatchEvent(new Event('focus'))
  await waitFor(() => expect(processNotifications).toHaveBeenCalledTimes(2))
})

test('processes when the app becomes visible again and refreshes the raw list', async () => {
  vi.mocked(processNotifications).mockReset()
  vi.mocked(processNotifications).mockResolvedValue({ processed: 1 })
  const qc = new QueryClient()
  const spy = vi.spyOn(qc, 'invalidateQueries')
  renderHook(() => useNotificationProcessor(), { wrapper: wrapper(qc) })
  await waitFor(() => expect(processNotifications).toHaveBeenCalledTimes(1))
  await waitFor(() => expect(spy).toHaveBeenCalledWith({ queryKey: ['raw-notifications'] }))
  Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true })
  document.dispatchEvent(new Event('visibilitychange'))
  await waitFor(() => expect(processNotifications).toHaveBeenCalledTimes(2))
})

test('keeps processing periodically while open', async () => {
  vi.useFakeTimers()
  vi.mocked(processNotifications).mockReset()
  vi.mocked(processNotifications).mockResolvedValue({ processed: 0 })
  renderHook(() => useNotificationProcessor(), { wrapper: wrapper(new QueryClient()) })
  await vi.advanceTimersByTimeAsync(0)
  expect(processNotifications).toHaveBeenCalledTimes(1)
  await vi.advanceTimersByTimeAsync(30_000)
  expect(processNotifications).toHaveBeenCalledTimes(2)
  vi.useRealTimers()
})

test('fixed expenses due today are recorded before notifications and refresh the screens', async () => {
  vi.mocked(processNotifications).mockResolvedValue({ processed: 0 })
  vi.mocked(materializeRecurring).mockResolvedValueOnce(1)
  const qc = new QueryClient()
  const spy = vi.spyOn(qc, 'invalidateQueries')
  renderHook(() => useNotificationProcessor(), { wrapper: wrapper(qc) })
  await waitFor(() => expect(spy).toHaveBeenCalledWith({ queryKey: ['tx'] }))
  expect(materializeRecurring).toHaveBeenCalledWith('h1', 'u-mom')
  expect(vi.mocked(materializeRecurring).mock.invocationCallOrder[0]).toBeLessThan(vi.mocked(processNotifications).mock.invocationCallOrder.at(-1)!)
})
