import { beforeEach, expect, test } from 'vitest'
import { createTestDb, type TestDb } from './harness'

let t: TestDb
let alice: string, eve: string, hid: string, rid: string

beforeEach(async () => {
  t = await createTestDb()
  alice = await t.newUser()
  eve = await t.newUser()
  hid = (await t.asUser(alice, (q) => q<{ id: string }>(`select create_household('우리집', '엄마') as id`))).rows[0].id
  rid = (await t.asUser(alice, (q) => q<{ id: string }>(
    `insert into recurring_expenses (household_id, name, amount, day_of_month, start_ym) values ($1, '관리비', 150000, 25, '2026-12') returning id`, [hid]))).rows[0].id
})

const record = (ym: string) => t.asUser(alice, (q) => q(
  `insert into transactions (household_id, type, amount, occurred_at, author_id, source, status, recurring_id, recurring_ym)
   values ($1, 'expense', 150000, now(), $2, 'recurring', 'confirmed', $3, $4) on conflict do nothing`, [hid, alice, rid, ym]))

test('a fixed expense is recorded once per month even if two phones try', async () => {
  await record('2026-12')
  await record('2026-12')
  await record('2027-01')
  const rows = await t.db.query(`select recurring_ym from transactions where recurring_id = $1 order by 1`, [rid])
  expect(rows.rows).toEqual([{ recurring_ym: '2026-12' }, { recurring_ym: '2027-01' }])
})

test('other households cannot see or add fixed expenses', async () => {
  const seen = await t.asUser(eve, (q) => q(`select * from recurring_expenses`))
  expect(seen.rows).toHaveLength(0)
  await expect(t.asUser(eve, (q) => q(
    `insert into recurring_expenses (household_id, name, amount, day_of_month, start_ym) values ($1, '몰래', 1, 1, '2026-12')`, [hid]))).rejects.toThrow()
})

test('day of month and amount are checked', async () => {
  await expect(t.asUser(alice, (q) => q(
    `insert into recurring_expenses (household_id, name, amount, day_of_month, start_ym) values ($1, '이상', 1000, 32, '2026-12')`, [hid]))).rejects.toThrow()
  await expect(t.asUser(alice, (q) => q(
    `insert into recurring_expenses (household_id, name, amount, day_of_month, start_ym) values ($1, '이상', 0, 1, '2026-12')`, [hid]))).rejects.toThrow()
})
