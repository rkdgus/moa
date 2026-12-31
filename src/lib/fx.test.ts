import { fetchKrwRate, fxMemo } from './fx'

const res = (ok: boolean, body: unknown) => async () => ({ ok, json: async () => body })

test('uses that day\'s rate, falls back to the latest, else null', async () => {
  const asked: string[] = []
  const f = (r: Array<() => Promise<{ ok: boolean; json(): Promise<unknown> }>>) => (u: string) => { asked.push(u); return r.shift()!() }
  expect(await fetchKrwRate('usd', '2026-12-15', f([res(true, { rates: { KRW: 1450.25 } })]))).toBe(1450.25)
  expect(asked[0]).toBe('https://api.frankfurter.dev/v1/2026-12-15?base=USD&symbols=KRW')
  expect(await fetchKrwRate('JPY', '2026-12-16', f([res(false, {}), res(true, { result: 'success', rates: { KRW: 9.1 } })]))).toBe(9.1)
  expect(await fetchKrwRate('EUR', '2026-12-17', f([async () => { throw new Error('offline') }, res(true, {})]))).toBeNull()
  expect(await fetchKrwRate('KRW', '2026-12-17')).toBe(1)
})

test('memo shows the original amount and the rate used', () => {
  expect(fxMemo('USD', 12.99, 1450.25)).toBe('USD 12.99 · 환율 1,450.25원 적용')
})
