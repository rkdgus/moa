import { beforeEach, expect, test } from 'vitest'
import { createTestDb, type TestDb } from './harness'

let t: TestDb
let alice: string, bob: string, carol: string, eve: string, hid: string

beforeEach(async () => {
  t = await createTestDb()
  ;[alice, bob, carol, eve] = [await t.newUser(), await t.newUser(), await t.newUser(), await t.newUser()]
  hid = (await t.asUser(alice, (q) => q<{ id: string }>(`select create_household('우리집', '엄마') as id`))).rows[0].id
})

const invite = () => t.asUser(alice, (q) => q<{ t: string }>(`select create_invite($1) as t`, [hid])).then((r) => r.rows[0].t)

test('owner creates household with default categories', async () => {
  const cats = await t.asUser(alice, (q) => q<{ name: string; type: string }>(`select name, type from categories`))
  expect(cats.rows).toHaveLength(14)
  expect(cats.rows.filter((c) => c.type === 'income').map((c) => c.name).sort()).toEqual(['급여', '기타수입', '부수입'].sort())
  const m = await t.asUser(alice, (q) => q(`select role, display_name from household_members`))
  expect(m.rows).toEqual([{ role: 'owner', display_name: '엄마' }])
})

test('create_household requires login', async () => {
  await expect(t.asUser(null, (q) => q(`select create_household('x', 'y')`))).rejects.toThrow()
})

test('accept_invite joins household and marks invite used', async () => {
  const token = await invite()
  expect(token).toMatch(/^[0-9a-f]{48}$/)
  const r = await t.asUser(bob, (q) => q<{ id: string }>(`select accept_invite($1, '아빠') as id`, [token]))
  expect(r.rows[0].id).toBe(hid)
  const inv = await t.db.query<{ used_by: string }>(`select used_by from invites where token = $1`, [token])
  expect(inv.rows[0].used_by).toBe(bob)
})

test('used invite is rejected', async () => {
  const token = await invite()
  await t.asUser(bob, (q) => q(`select accept_invite($1, '아빠')`, [token]))
  await expect(t.asUser(carol, (q) => q(`select accept_invite($1, '언니')`, [token]))).rejects.toThrow(/invalid_invite/)
})

test('expired invite is rejected', async () => {
  const token = await invite()
  await t.db.query(`update invites set expires_at = now() - interval '1 minute' where token = $1`, [token])
  await expect(t.asUser(bob, (q) => q(`select accept_invite($1, '아빠')`, [token]))).rejects.toThrow(/invalid_invite/)
})

test('unknown invite is rejected', async () => {
  await expect(t.asUser(bob, (q) => q(`select accept_invite('nope', '아빠')`))).rejects.toThrow(/invalid_invite/)
})

test('existing member accepting returns household without consuming invite', async () => {
  const token = await invite()
  const r = await t.asUser(alice, (q) => q<{ id: string }>(`select accept_invite($1, '엄마') as id`, [token]))
  expect(r.rows[0].id).toBe(hid)
  const inv = await t.db.query<{ used_by: string | null }>(`select used_by from invites where token = $1`, [token])
  expect(inv.rows[0].used_by).toBeNull()
})

test('non-member cannot create invite', async () => {
  await expect(t.asUser(eve, (q) => q(`select create_invite($1)`, [hid]))).rejects.toThrow()
})

test('anon cannot execute RPCs', async () => {
  for (const fn of ['create_household(text, text)', 'create_invite(uuid)', 'accept_invite(text, text)']) {
    const r = await t.db.query<{ ok: boolean }>(`select has_function_privilege('anon', $1, 'execute') as ok`, [fn])
    expect(r.rows[0].ok, fn).toBe(false)
  }
})
