import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { beforeEach, expect, test } from 'vitest'
import { createTestDb, type TestDb } from './harness'

const SQL = readFileSync(join(import.meta.dirname, '../../supabase/migrations/0008_notification_merchant_backfill.sql'), 'utf8')

let t: TestDb
let hid: string

beforeEach(async () => {
  t = await createTestDb()
  const alice = await t.newUser()
  hid = (await t.asUser(alice, (q) => q<{ id: string }>(`select create_household('우리집', '엄마') as id`))).rows[0].id
})

async function seed(pkg: string, title: string, body: string, merchant: string | null) {
  const tx = await t.db.query<{ id: string }>(
    `insert into transactions (household_id, type, amount, occurred_at, source, status, merchant)
     values ($1, 'expense', 1000, now(), 'notification', 'pending', $2) returning id`, [hid, merchant])
  const id = tx.rows[0].id
  await t.db.query(
    `insert into raw_notifications (household_id, package_name, title, body, posted_at, content_hash, status, transaction_id)
     values ($1, $2, $3, $4, now(), $5, 'parsed', $6)`, [hid, pkg, title, body, id, id])
  return id
}
const merchantOf = async (id: string) => (await t.db.query<{ merchant: string | null }>('select merchant from transactions where id = $1', [id])).rows[0].merchant

test('fills blank merchants from the title or the first body line, leaves the rest alone', async () => {
  const fromTitle = await seed('com.lcacApp', '땅스부대찌개 외도점', '11,900원 승인\nMobile x LOCA SE(4*5*)', null)
  const fromBody = await seed('com.lcacApp', '롯데카드', '주식회사 트레일월드 (Trail World Co., Lt\n100,000원 승인', '')
  const kept = await seed('com.lcacApp', '이마트', '45,000원 승인', '스타벅스')
  const kakao = await seed('com.kakao.talk', '엄마', '승인 12,000원', null)
  const cardBody = await seed('com.kbcard.cxh.appcard', 'KB Pay', 'KB국민카드 승인\n12,000원', null)
  await t.db.exec(SQL)
  await t.db.exec(SQL) // 두 번 실행해도 같다
  expect(await merchantOf(fromTitle)).toBe('땅스부대찌개 외도점')
  expect(await merchantOf(fromBody)).toBe('주식회사 트레일월드 (Trail World Co., Lt')
  expect(await merchantOf(kept)).toBe('스타벅스')
  expect(await merchantOf(kakao)).toBeNull()
  expect(await merchantOf(cardBody)).toBeNull()
})
