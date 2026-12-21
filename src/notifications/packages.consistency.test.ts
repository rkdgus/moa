import { readFileSync } from 'node:fs'
import { CARD_APP_PACKAGES, KAKAO_PACKAGE } from './parse'
import { BANK_APP_PACKAGES } from './bank'

const extract = (text: string, quote: string) =>
  new Set([...text.matchAll(new RegExp(`${quote}([a-zA-Z0-9_.]+)${quote}`, 'g'))].map((m) => m[1]))

test('package lists match across web parser, android app and server', () => {
  const web = new Set([...Object.keys(CARD_APP_PACKAGES), ...Object.keys(BANK_APP_PACKAGES), KAKAO_PACKAGE])
  const kotlin = extract(readFileSync('android/app/src/main/java/com/moa/ledger/AllowedPackages.kt', 'utf8'), '"')
  const sql = readFileSync('supabase/migrations/0009_bank_notifications.sql' /* 허용 목록의 최신 정의 */, 'utf8')
  const block = sql.slice(sql.indexOf('-- allowed-packages:start'), sql.indexOf('-- allowed-packages:end'))
  const server = extract(block.split('\n').slice(1).join('\n'), "'")
  expect([...kotlin].sort()).toEqual([...web].sort())
  expect([...server].sort()).toEqual([...web].sort())
})
