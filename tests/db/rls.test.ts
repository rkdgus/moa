import { beforeEach, expect, test } from 'vitest'
import { createTestDb, type TestDb } from './harness'

let t: TestDb
let alice: string, bob: string, eve: string, hid: string

async function addTx(uid: string, h: string, amount = 12000, categoryId: string | null = null) {
  return t.asUser(uid, (q) =>
    q<{ id: string }>(
      `insert into transactions (household_id, occurred_at, amount, type, category_id, author_id)
       values ($1, now(), $2, 'expense', $3, $4) returning id`,
      [h, amount, categoryId, uid],
    ),
  )
}

/** 보이는 행 수. 권한 자체가 없으면(permission denied) 0으로 본다. */
async function visibleRows(uid: string | null, table: string) {
  try {
    return (await t.asUser(uid, (q) => q(`select * from ${table}`))).rows.length
  } catch (e) {
    if (e instanceof Error && /permission denied/.test(e.message)) return 0
    throw e
  }
}

beforeEach(async () => {
  t = await createTestDb()
  alice = await t.newUser()
  bob = await t.newUser()
  eve = await t.newUser()
  hid = (await t.asUser(alice, (q) => q<{ id: string }>(`select create_household('우리집', '엄마') as id`))).rows[0].id
  const token = (await t.asUser(alice, (q) => q<{ t: string }>(`select create_invite($1) as t`, [hid]))).rows[0].t
  await t.asUser(bob, (q) => q(`select accept_invite($1, '아빠')`, [token]))
})

test('non-member cannot read household data', async () => {
  await addTx(alice, hid)
  for (const table of ['households', 'household_members', 'transactions', 'categories', 'budgets', 'invites']) {
    expect(await visibleRows(eve, table), table).toBe(0)
  }
})

test('anon sees nothing', async () => {
  await addTx(alice, hid)
  for (const table of ['households', 'transactions', 'categories']) {
    expect(await visibleRows(null, table), table).toBe(0)
  }
})

test('non-member cannot insert transaction into other household', async () => {
  await expect(addTx(eve, hid)).rejects.toThrow()
})

test('member can read and edit other member transactions', async () => {
  const id = (await addTx(alice, hid)).rows[0].id
  const r = await t.asUser(bob, (q) => q(`update transactions set memo = '수정' where id = $1 returning id`, [id]))
  expect(r.rows).toHaveLength(1)
  const members = await t.asUser(bob, (q) => q(`select display_name from household_members order by display_name`))
  expect(members.rows).toEqual([{ display_name: '아빠' }, { display_name: '엄마' }])
})

test('non-member cannot update or delete transactions', async () => {
  const id = (await addTx(alice, hid)).rows[0].id
  const u = await t.asUser(eve, (q) => q(`update transactions set amount = 1 where id = $1 returning id`, [id]))
  const d = await t.asUser(eve, (q) => q(`delete from transactions where id = $1 returning id`, [id]))
  expect(u.rows).toHaveLength(0)
  expect(d.rows).toHaveLength(0)
})

test('member cannot move transaction to another household', async () => {
  const other = (await t.asUser(eve, (q) => q<{ id: string }>(`select create_household('남의집', '이브') as id`))).rows[0].id
  const id = (await addTx(alice, hid)).rows[0].id
  await expect(t.asUser(alice, (q) => q(`update transactions set household_id = $1 where id = $2`, [other, id]))).rejects.toThrow()
})

test('deleting category keeps transactions with null category', async () => {
  const cat = (await t.asUser(alice, (q) => q<{ id: string }>(`select id from categories where name = '식비'`))).rows[0].id
  const id = (await addTx(alice, hid, 5000, cat)).rows[0].id
  await t.asUser(alice, (q) => q(`delete from categories where id = $1`, [cat]))
  const r = await t.asUser(alice, (q) => q<{ category_id: string | null }>(`select category_id from transactions where id = $1`, [id]))
  expect(r.rows).toEqual([{ category_id: null }])
})

test('amount must be positive', async () => {
  await expect(addTx(alice, hid, 0)).rejects.toThrow()
  await expect(addTx(alice, hid, -1)).rejects.toThrow()
})

test('budget unique per month and category', async () => {
  const cat = (await t.asUser(alice, (q) => q<{ id: string }>(`select id from categories where name = '식비'`))).rows[0].id
  const ins = `insert into budgets (household_id, year_month, category_id, amount) values ($1, '2026-12', $2, 300000)`
  await t.asUser(alice, (q) => q(ins, [hid, cat]))
  await expect(t.asUser(alice, (q) => q(ins, [hid, cat]))).rejects.toThrow()
})

test('member cannot change own role or move membership to another household', async () => {
  const other = (await t.asUser(eve, (q) => q<{ id: string }>(`select create_household('남의집', '이브') as id`))).rows[0].id
  // 역할 올리기
  await t.asUser(bob, (q) => q(`update household_members set role = 'owner' where user_id = auth.uid()`)).catch(() => {})
  // WHERE 없이 다른 장부로 옮기기 (탈취 시도)
  await t.asUser(eve, (q) => q(`update household_members set household_id = $1, role = 'owner'`, [hid])).catch(() => {})
  const rows = await t.db.query<{ user_id: string; household_id: string; role: string }>(
    `select user_id, household_id, role from household_members where user_id in ($1, $2)`, [bob, eve])
  expect(rows.rows.find((r) => r.user_id === bob)).toMatchObject({ household_id: hid, role: 'member' })
  expect(rows.rows.find((r) => r.user_id === eve)).toMatchObject({ household_id: other, role: 'owner' })
})

test('member can read own household rows (table grants exist)', async () => {
  await addTx(alice, hid)
  for (const table of ['households', 'household_members', 'transactions', 'categories']) {
    expect(await visibleRows(bob, table), table).toBeGreaterThan(0)
  }
})
