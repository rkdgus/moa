import { renderHook } from '@testing-library/react'
import { vi } from 'vitest'
import { handleBack, installBackHandler, useBackClose } from './backHandler'

test('back closes the most recently opened sheet first, then reports nothing to close', () => {
  const a = vi.fn()
  const b = vi.fn()
  const ha = renderHook(() => useBackClose(a))
  const hb = renderHook(() => useBackClose(b))
  expect(handleBack()).toBe(true)
  expect(b).toHaveBeenCalledTimes(1)
  expect(a).not.toHaveBeenCalled()
  hb.unmount() // 시트가 닫히며 등록 해제
  expect(handleBack()).toBe(true)
  expect(a).toHaveBeenCalledTimes(1)
  ha.unmount()
  expect(handleBack()).toBe(false)
})

test('the latest onClose is used after re-render', () => {
  let close = vi.fn()
  const h = renderHook(({ fn }) => useBackClose(fn), { initialProps: { fn: close } })
  const next = vi.fn()
  h.rerender({ fn: next })
  handleBack()
  expect(next).toHaveBeenCalled()
  expect(close).not.toHaveBeenCalled()
  h.unmount()
})

test('installs a global hook the Android app calls', () => {
  installBackHandler()
  expect((window as unknown as { moaHandleBack: () => boolean }).moaHandleBack()).toBe(false)
})
