import { beforeEach, expect, test } from 'vitest'
import { createTestDb, type TestDb } from './harness'

let t: TestDb
let alice: string, bob: string, eve: string, hid: string

const ingest = (uid: string, body = 'KB국민카드1234승인 홍*동 12,000원 일시불 12/15 14:30 스타벅스', at = '2026-12-15T05:30:10Z') =>
  t.asUser(uid, (q) => q<{ id: string }>(`select ingest_notification($1, 'com.kbcard.cxh.appcard', 'KB국민카드', $2, $3) as id`, [hid, body, at]))
    .then((r) => r.rows[0].id)

beforeEach(async () => {
  t = await createTestDb()
  ;[alice, bob, eve] = [await t.newUser(), await t.newUser(), await t.newUser()]
  hid = (await t.asUser(alice, (q) => q<{ id: string }>(`select create_household('우리집', '엄마') as id`))).rows[0].id
  const token = (await t.asUser(alice, (q) => q<{ t: string }>(`select create_invite($1) as t`, [hid]))).rows[0].t
  await t.asUser(bob, (q) => q(`select accept_invite($1, '아빠')`, [token]))
})

test('ingest dedups identical notification (same minute)', async () => {
  const a = await ingest(alice)
  const b = await ingest(alice, undefined, '2026-12-15T05:30:50Z')
  expect(b).toBe(a)
  const c = await ingest(alice, undefined, '2026-12-15T05:40:00Z')
  expect(c).not.toBe(a)
  const r = await t.asUser(alice, (q) => q<{ device_user_id: string; status: string }>(`select device_user_id, status from raw_notifications where id = $1`, [a]))
  expect(r.rows[0]).toEqual({ device_user_id: alice, status: 'new' })
})

test('non-member cannot ingest', async () => {
  await expect(ingest(eve)).rejects.toThrow()
})

test('claim returns each row once across two users', async () => {
  await ingest(alice)
  await ingest(alice, '삼성카드(5678)승인 3,000원 일시불 12/15 15:00 GS25')
  const first = await t.asUser(alice, (q) => q<{ id: string }>(`select id from claim_notifications($1)`, [hid]))
  const second = await t.asUser(bob, (q) => q<{ id: string }>(`select id from claim_notifications($1)`, [hid]))
  expect(first.rows).toHaveLength(2)
  expect(second.rows).toHaveLength(0)
})

test('stale processing is reclaimed', async () => {
  const id = await ingest(alice)
  await t.asUser(alice, (q) => q(`select claim_notifications($1)`, [hid]))
  await t.db.query(`update raw_notifications set claimed_at = now() - interval '6 minutes' where id = $1`, [id])
  const again = await t.asUser(bob, (q) => q<{ id: string }>(`select id from claim_notifications($1)`, [hid]))
  expect(again.rows.map((r) => r.id)).toEqual([id])
})

test('non-member cannot claim or read raw notifications', async () => {
  await ingest(alice)
  await expect(t.asUser(eve, (q) => q(`select * from claim_notifications($1)`, [hid]))).rejects.toThrow()
  const r = await t.asUser(eve, (q) => q(`select * from raw_notifications`)).then((x) => x.rows.length).catch(() => 0)
  expect(r).toBe(0)
})

test('amount null only allowed for pending', async () => {
  const ins = (status: string) =>
    t.asUser(alice, (q) => q(`insert into transactions (household_id, occurred_at, amount, type, status) values ($1, now(), null, 'expense', $2)`, [hid, status]))
  await expect(ins('pending')).resolves.toBeDefined()
  await expect(ins('confirmed')).rejects.toThrow()
})

test('cards: member can add, deleting card keeps transactions', async () => {
  const card = (await t.asUser(alice, (q) => q<{ id: string }>(
    `insert into cards (household_id, owner_id, issuer, last4, nickname) values ($1, $2, 'kb', '1234', '국민') returning id`, [hid, bob]))).rows[0].id
  const tx = (await t.asUser(alice, (q) => q<{ id: string }>(
    `insert into transactions (household_id, occurred_at, amount, type, card_id) values ($1, now(), 1000, 'expense', $2) returning id`, [hid, card]))).rows[0].id
  await t.asUser(bob, (q) => q(`delete from cards where id = $1`, [card]))
  const r = await t.asUser(alice, (q) => q<{ card_id: string | null }>(`select card_id from transactions where id = $1`, [tx]))
  expect(r.rows).toEqual([{ card_id: null }])
  await expect(t.asUser(alice, (q) => q(`insert into cards (household_id, owner_id, issuer, last4) values ($1, $2, 'kb', '12a4')`, [hid, bob]))).rejects.toThrow()
})

test('merchant rules and installment plans are member-only', async () => {
  const cat = (await t.asUser(alice, (q) => q<{ id: string }>(`select id from categories where name = '카페·간식'`))).rows[0].id
  await t.asUser(alice, (q) => q(`insert into merchant_rules (household_id, merchant_key, category_id) values ($1, '스타벅스', $2)`, [hid, cat]))
  await t.asUser(alice, (q) => q(`insert into installment_plans (household_id, merchant, total_amount, months, approved_at) values ($1, '노트북', 1200000, 12, now())`, [hid]))
  for (const table of ['merchant_rules', 'installment_plans']) {
    expect((await t.asUser(bob, (q) => q(`select * from ${table}`))).rows.length, table).toBe(1)
    const n = await t.asUser(eve, (q) => q(`select * from ${table}`)).then((x) => x.rows.length).catch(() => 0)
    expect(n, table).toBe(0)
  }
})

// --- 검토 지적 재현 ---
test('claim is a household lease: second device gets nothing while first is processing', async () => {
  await ingest(alice)
  const a = await t.asUser(alice, (q) => q<{ id: string }>(`select id from claim_notifications($1)`, [hid]))
  expect(a.rows).toHaveLength(1)
  await ingest(alice, '[Web발신]\nKB국민카드 1234 승인 12,000원', '2026-12-15T05:31:00Z')
  const b = await t.asUser(bob, (q) => q(`select id from claim_notifications($1)`, [hid]))
  expect(b.rows).toHaveLength(0)
  // 첫 기기가 끝내면 다음 기기가 가져갈 수 있다
  await t.asUser(alice, (q) => q(`update raw_notifications set status = 'parsed' where id = $1`, [a.rows[0].id]))
  const c = await t.asUser(bob, (q) => q(`select id from claim_notifications($1)`, [hid]))
  expect(c.rows).toHaveLength(1)
})

test('ignored notification body is wiped', async () => {
  const id = await ingest(alice, '친구 대화 내용')
  await t.asUser(alice, (q) => q(`update raw_notifications set status = 'ignored' where id = $1`, [id]))
  const r = await t.db.query<{ body: string }>(`select body from raw_notifications where id = $1`, [id])
  expect(r.rows[0].body).toBe('')
})

test('members can only update processing columns of raw notifications', async () => {
  const id = await ingest(alice)
  await expect(t.asUser(bob, (q) => q(`update raw_notifications set body = 'x' where id = $1`, [id]))).rejects.toThrow()
  await expect(t.asUser(bob, (q) => q(`update raw_notifications set device_user_id = $2 where id = $1`, [id, bob]))).rejects.toThrow()
  await expect(t.asUser(bob, (q) => q(`update raw_notifications set status = 'parsed', parse_error = null where id = $1`, [id]))).resolves.toBeDefined()
})

test('transactions can be soft-cancelled', async () => {
  const r = await t.asUser(alice, (q) => q<{ cancelled_at: string }>(
    `insert into transactions (household_id, occurred_at, amount, type, cancelled_at) values ($1, now(), 1000, 'expense', now()) returning cancelled_at`, [hid]))
  expect(r.rows[0].cancelled_at).toBeTruthy()
})

test('migration seeds one card per issuer for households that existed before it', async () => {
  const fresh = await createTestDb()
  const u = await fresh.newUser()
  // 0005 이전에 만든 장부가 있다고 보고 시드 구문을 다시 실행
  const h = (await fresh.asUser(u, (q) => q<{ id: string }>(`select create_household('집', '나') as id`))).rows[0].id
  const sql = (await import('node:fs')).readFileSync('supabase/migrations/0005_notifications.sql', 'utf8')
  await fresh.db.exec(sql.slice(sql.indexOf('-- 기존 가계부마다')))
  await fresh.db.exec(sql.slice(sql.indexOf('-- 기존 가계부마다')))
  const r = await fresh.db.query<{ issuer: string; owner_id: string | null }>(`select issuer, owner_id from cards where household_id = $1 order by issuer`, [h])
  expect(r.rows).toEqual([
    { issuer: 'kb', owner_id: null }, { issuer: 'lotte', owner_id: null }, { issuer: 'nh', owner_id: null }, { issuer: 'samsung', owner_id: null },
  ])
})
