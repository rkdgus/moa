import { beforeEach, expect, test } from 'vitest'
import { createTestDb, type TestDb } from './harness'

let t: TestDb
let alice: string, bob: string, eve: string, hid: string

const register = (uid: string, name = '엄마 폰') =>
  t.asUser(uid, (q) => q<{ device_id: string; device_key: string }>(`select * from register_device($1, $2)`, [hid, name])).then((r) => r.rows[0])

const send = (key: string, pkg = 'com.kakao.talk', body = 'KB국민카드1234승인 12,000원 12/15 14:30 스타벅스') =>
  t.asUser(null, (q) => q<{ id: string }>(`select ingest_notification_with_key($1, $2, 'KB국민카드', $3, '2026-12-15T05:30:10Z') as id`, [key, pkg, body]))
    .then((r) => r.rows[0].id)

beforeEach(async () => {
  t = await createTestDb()
  ;[alice, bob, eve] = [await t.newUser(), await t.newUser(), await t.newUser()]
  hid = (await t.asUser(alice, (q) => q<{ id: string }>(`select create_household('우리집', '엄마') as id`))).rows[0].id
  const token = (await t.asUser(alice, (q) => q<{ t: string }>(`select create_invite($1) as t`, [hid]))).rows[0].t
  await t.asUser(bob, (q) => q(`select accept_invite($1, '아빠')`, [token]))
})

test('register returns key once and stores only hash', async () => {
  const d = await register(alice)
  expect(d.device_key).toMatch(/^[0-9a-f]{64}$/)
  await expect(t.asUser(alice, (q) => q(`select key_hash from devices`))).rejects.toThrow(/permission denied/)
  const rows = await t.asUser(alice, (q) => q<{ id: string; name: string; user_id: string }>(`select id, name, user_id from devices`))
  expect(rows.rows).toEqual([{ id: d.device_id, name: '엄마 폰', user_id: alice }])
  const raw = await t.db.query<{ key_hash: string }>(`select key_hash from devices`)
  expect(raw.rows[0].key_hash).not.toBe(d.device_key)
})

test('ingest with key stores raw as device owner', async () => {
  const d = await register(alice)
  const a = await send(d.device_key)
  const b = await send(d.device_key)
  expect(b).toBe(a)
  const r = await t.db.query<{ device_user_id: string }>(`select device_user_id from raw_notifications where id = $1`, [a])
  expect(r.rows[0].device_user_id).toBe(alice)
  const seen = await t.db.query<{ last_seen_at: string | null }>(`select last_seen_at from devices`)
  expect(seen.rows[0].last_seen_at).not.toBeNull()
})

test('revoked key rejected', async () => {
  const d = await register(alice)
  await t.asUser(bob, (q) => q(`select revoke_device($1)`, [d.device_id]))
  await expect(send(d.device_key)).rejects.toThrow(/invalid_device_key/)
  await expect(send('0'.repeat(64))).rejects.toThrow(/invalid_device_key/)
})

test('non-allowed package rejected', async () => {
  const d = await register(alice)
  await expect(send(d.device_key, 'com.whatsapp')).rejects.toThrow(/package_not_allowed/)
  expect((await t.db.query(`select 1 from raw_notifications`)).rows).toHaveLength(0)
})

test('bank apps are accepted and bank rows can be saved (0009)', async () => {
  const d = await register(alice)
  await send(d.device_key, 'com.kbstar.kbbank', '[KB]12/21 09:00 홍길동 입금 100,000')
  expect((await t.db.query(`select package_name from raw_notifications`)).rows).toEqual([{ package_name: 'com.kbstar.kbbank' }])
  await t.asUser(alice, (q) => q(
    `insert into transactions (household_id, occurred_at, amount, type, source, status, payment_method, bank) values ($1, now(), 100000, 'income', 'notification', 'confirmed', 'bank', 'kb')`, [hid]))
  await expect(t.asUser(alice, (q) => q(
    `insert into transactions (household_id, occurred_at, amount, type, payment_method, bank) values ($1, now(), 1, 'income', 'bank', 'nowhere')`, [hid]))).rejects.toThrow()
})

test('non-member cannot register or revoke', async () => {
  const d = await register(alice)
  await expect(register(eve)).rejects.toThrow()
  await expect(t.asUser(eve, (q) => q(`select revoke_device($1)`, [d.device_id]))).rejects.toThrow()
})

test('anon cannot call register_device', async () => {
  await expect(t.asUser(null, (q) => q(`select * from register_device($1, 'x')`, [hid]))).rejects.toThrow()
})
