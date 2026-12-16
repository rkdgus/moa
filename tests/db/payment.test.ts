import { beforeEach, expect, test } from 'vitest'
import { createTestDb, type TestDb } from './harness'

let t: TestDb
let alice: string, hid: string

beforeEach(async () => {
  t = await createTestDb()
  alice = await t.newUser()
  hid = (await t.asUser(alice, (q) => q<{ id: string }>(`select create_household('우리집', '엄마') as id`))).rows[0].id
})

const insert = (method: string | null) => t.asUser(alice, (q) => q(
  `insert into transactions (household_id, type, amount, occurred_at, author_id, source, status, payment_method)
   values ($1, 'expense', 1000, now(), $2, 'manual', 'confirmed', $3)`, [hid, alice, method]))

test('payment_method accepts cash, card and null; rejects others', async () => {
  await insert('cash')
  await insert('card')
  await insert(null)
  await expect(insert('bitcoin')).rejects.toThrow()
})
