import { vi } from 'vitest'

const native = vi.hoisted(() => ({ isNative: false, shareFile: vi.fn() }))
vi.mock('../../native/moaBridge', () => ({
  isNativeApp: () => native.isNative,
  MoaBridge: { shareFile: native.shareFile },
}))

import { AppUpdateNeeded, saveFile, XLSX_MIME } from './exportExcel'

afterEach(() => { native.isNative = false; native.shareFile.mockReset() })

test('in the app, passes the file to the native share method as base64', async () => {
  native.isNative = true
  native.shareFile.mockResolvedValue(undefined)
  await saveFile('a.xlsx', new Uint8Array([104, 105]), XLSX_MIME)
  expect(native.shareFile).toHaveBeenCalledWith({ name: 'a.xlsx', base64: 'aGk=', mimeType: XLSX_MIME })
})

test('an old app without the method asks for an update', async () => {
  native.isNative = true
  native.shareFile.mockRejectedValue(Object.assign(new Error('not implemented'), { code: 'UNIMPLEMENTED' }))
  await expect(saveFile('a.xlsx', new Uint8Array([1]), XLSX_MIME)).rejects.toBeInstanceOf(AppUpdateNeeded)
})

test('in the browser, downloads through a link', async () => {
  const create = vi.fn(() => 'blob:x')
  Object.assign(URL, { createObjectURL: create, revokeObjectURL: vi.fn() })
  const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
  await saveFile('moa-통계-2026-12.xlsx', new Uint8Array([1]), XLSX_MIME)
  expect(create).toHaveBeenCalled()
  expect(click).toHaveBeenCalled()
  expect(native.shareFile).not.toHaveBeenCalled()
})
