import { processNotifications, type ProcessorDeps, type RawRow, type TxInsert } from './notifications'
import type { Card } from '../lib/types'

function memDeps(raws: RawRow[], opts: { cards?: Card[]; rules?: Record<string, string>; rate?: number | null; unpriced?: Array<{ id: string; original_currency: string; original_amount: number; occurred_at: string }> } = {}) {
  const priced: Array<{ id: string; amount: number; memo: string }> = []
  const rateAsks: string[] = []
  const txs: Array<TxInsert & { id: string }> = []
  const plans: Array<{ id: string; total_amount: number }> = []
  const marks: Record<string, { status: string; transactionId: string | null; parseError: string | null }> = {}
  let n = 0
  const deps: ProcessorDeps = {
    claim: async () => raws.splice(0),
    recentTxs: async () => [],
    planTotals: async (ids) => Object.fromEntries(plans.filter((p) => ids.includes(p.id)).map((p) => [p.id, p.total_amount])),
    cards: async () => opts.cards ?? [],
    merchantRules: async () => new Map(Object.entries(opts.rules ?? {})),
    insertPlan: async (p) => { const id = `plan${++n}`; plans.push({ id, total_amount: p.total_amount }); return id },
    insertTxs: async (rows) => rows.map((r) => { const id = `tx${++n}`; txs.push({ ...r, id }); return id }),
    cancelTxs: async () => {},
    cancelPlan: async () => {},
    markRaw: async (id, m) => { marks[id] = { status: m.status, transactionId: m.transactionId ?? null, parseError: m.parseError ?? null } },
    krwRate: async (cur, ymd) => { rateAsks.push(`${cur}|${ymd}`); return opts.rate === undefined ? null : opts.rate },
    unpricedForeign: async () => opts.unpriced ?? [],
    setPrice: async (id, amount, memo) => { priced.push({ id, amount, memo }) },
  }
  return { deps, txs, marks, priced, rateAsks }
}

const row = (id: string, p: Partial<RawRow>): RawRow => ({
  id, packageName: 'com.kbcard.cxh.appcard', title: 'KB국민카드', body: '', postedAt: '2026-12-15T05:30:20Z', deviceUserId: 'u-mom', ...p,
})
const KB = 'KB국민카드1234승인\n홍*동님\n12,000원 일시불\n12/15 14:30\n스타벅스강남점'

test('approval creates pending notification transaction and marks raw parsed', async () => {
  const { deps, txs, marks } = memDeps([row('r1', { body: KB })])
  expect(await processNotifications('h1', deps)).toEqual({ processed: 1 })
  expect(txs).toHaveLength(1)
  expect(txs[0]).toMatchObject({
    household_id: 'h1', amount: 12000, type: 'expense', status: 'pending', source: 'notification', merchant: '스타벅스강남점',
    card_issuer: 'kb', card_last4: '1234', author_id: 'u-mom', raw_notification_id: 'r1', category_id: null, payment_method: 'card',
  })
  expect(marks.r1).toEqual({ status: 'parsed', transactionId: txs[0].id, parseError: null })
})

test('same payment via card app and KakaoTalk yields one transaction', async () => {
  const { deps, txs, marks } = memDeps([
    row('r1', { body: KB }),
    row('r2', { packageName: 'com.kakao.talk', body: '[Web발신]\nKB국민카드 1234 승인\n홍*동님\n12,000원 일시불\n12/15 14:31\n스타벅스강남점', deviceUserId: 'u-dad' }),
  ])
  await processNotifications('h1', deps)
  expect(txs).toHaveLength(1)
  expect(marks.r2).toEqual({ status: 'parsed', transactionId: txs[0].id, parseError: null })
})

test('ordinary KakaoTalk message is ignored without a transaction', async () => {
  const { deps, txs, marks } = memDeps([row('r1', { packageName: 'com.kakao.talk', title: '엄마', body: '저녁 뭐 먹어?' })])
  await processNotifications('h1', deps)
  expect(txs).toHaveLength(0)
  expect(marks.r1.status).toBe('ignored')
})

test('merchant rule category and card owner as author', async () => {
  const card: Card = { id: 'c1', household_id: 'h1', owner_id: 'u-dad', issuer: 'kb', last4: '1234', nickname: null }
  const { deps, txs } = memDeps([row('r1', { body: KB })], { cards: [card], rules: { 스타벅스강남점: 'cat-cafe' } })
  await processNotifications('h1', deps)
  expect(txs[0]).toMatchObject({ category_id: 'cat-cafe', author_id: 'u-dad', card_id: 'c1' })
})

test('single card of an issuer is used when last4 is masked', async () => {
  const card: Card = { id: 'c9', household_id: 'h1', owner_id: 'u-dad', issuer: 'lotte', last4: '9010', nickname: null }
  const { deps, txs } = memDeps([row('r1', { packageName: 'com.lcacApp', body: '롯데카드(9*1*)승인\n홍*동\n45,000원 일시불\n12/15 18:20\n이마트' })], { cards: [card] })
  await processNotifications('h1', deps)
  expect(txs[0]).toMatchObject({ card_id: 'c9', author_id: 'u-dad' })
})

test('installment creates 3 rows linked to a plan, only first pending', async () => {
  const { deps, txs } = memDeps([row('r1', { body: '삼성카드(5678)승인 홍*동\n1,200,000원 03개월\n12/15 16:00 하이마트' })])
  await processNotifications('h1', deps)
  expect(txs.map((t) => [t.amount, t.status, t.installment_seq, t.raw_notification_id])).toEqual([
    [400000, 'pending', 1, 'r1'], [400000, 'confirmed', 2, null], [400000, 'confirmed', 3, null],
  ])
  expect(new Set(txs.map((t) => t.installment_plan_id)).size).toBe(1)
})

test('unparseable card notification becomes failed with a pending row', async () => {
  const { deps, txs, marks } = memDeps([row('r1', { packageName: 'kr.co.samsungcard.mpocket', body: '삼성카드 승인 안내. 자세한 내용은 앱에서' })])
  await processNotifications('h1', deps)
  expect(txs[0]).toMatchObject({ amount: null, status: 'pending' })
  expect(marks.r1).toMatchObject({ status: 'failed', parseError: '금액을 찾지 못함' })
})

test('write error releases the row back to new', async () => {
  const { deps, marks } = memDeps([row('r1', { body: KB })])
  deps.insertTxs = async () => { throw new Error('network') }
  await processNotifications('h1', deps)
  expect(marks.r1.status).toBe('new')
})

test('cancel soft-cancels; same cancel via KakaoTalk does not create a refund', async () => {
  const { deps, txs } = memDeps([
    row('r1', { body: KB }),
    row('r2', { body: 'KB국민카드1234취소\n12,000원 일시불\n12/15 14:40\n스타벅스강남점', postedAt: '2026-12-15T05:40:10Z' }),
    row('r3', { packageName: 'com.kakao.talk', body: 'KB국민카드 1234 취소\n12,000원 일시불\n12/15 14:40\n스타벅스강남점', postedAt: '2026-12-15T05:40:30Z' }),
  ])
  const cancelled: string[] = []
  deps.cancelTxs = async (ids) => { cancelled.push(...ids) }
  await processNotifications('h1', deps)
  expect(txs).toHaveLength(1)
  expect(cancelled).toEqual([txs[0].id])
})

describe('bank notifications', () => {
  const KB_DEP = '[KB]12/21 09:00\n123456**789\n(주)모아상사\n입금\n3,200,000\n잔액5,432,100'

  test('deposit becomes a confirmed income on the bank, with the counterparty rule category', async () => {
    const { deps, txs, marks } = memDeps([row('r1', { packageName: 'com.kbstar.kbbank', title: 'KB스타뱅킹', body: KB_DEP })], { rules: { 모아상사: 'cat-pay' } })
    await processNotifications('h1', deps)
    expect(txs).toHaveLength(1)
    expect(txs[0]).toMatchObject({
      type: 'income', status: 'confirmed', amount: 3200000, merchant: '(주)모아상사', category_id: 'cat-pay',
      payment_method: 'bank', bank: 'kb', card_issuer: null, card_id: null, source: 'notification', raw_notification_id: 'r1',
    })
    expect(marks.r1.status).toBe('parsed')
  })

  test('same deposit via the bank app and 알림톡 is recorded once', async () => {
    const { deps, txs, marks } = memDeps([
      row('r1', { packageName: 'com.kbstar.kbbank', title: 'KB스타뱅킹', body: KB_DEP }),
      row('r2', { packageName: 'com.kakao.talk', title: 'KB국민은행', body: KB_DEP }),
    ])
    await processNotifications('h1', deps)
    expect(txs).toHaveLength(1)
    expect(marks.r2).toMatchObject({ status: 'parsed', transactionId: txs[0].id })
  })

  test('withdrawal goes to the check list; card bill auto-debit is skipped', async () => {
    const { deps, txs, marks } = memDeps([
      row('r1', { packageName: 'nh.smart.banking', title: 'NH스마트뱅킹', body: '농협 출금35,000원\n12/21 09:00 351-****-5678 관리비 잔액1,234,000원' }),
      row('r2', { packageName: 'nh.smart.banking', title: 'NH스마트뱅킹', body: '농협 출금523,000원\n12/21 09:05 351-****-5678 롯데카드 잔액711,000원' }),
    ])
    await processNotifications('h1', deps)
    expect(txs).toHaveLength(1)
    expect(txs[0]).toMatchObject({ type: 'expense', status: 'pending', amount: 35000, merchant: '관리비', payment_method: 'bank', bank: 'nh' })
    expect(marks.r2).toMatchObject({ status: 'ignored', parseError: '카드값 자동이체' })
  })

  test('bank notice with no readable amount lands in the check list with the raw text', async () => {
    const { deps, txs, marks } = memDeps([row('r1', { packageName: 'com.kbstar.kbbank', title: 'KB스타뱅킹', body: '입금 내역이 있습니다' })])
    await processNotifications('h1', deps)
    expect(txs[0]).toMatchObject({ amount: null, status: 'pending', payment_method: 'bank', bank: 'kb' })
    expect(marks.r1).toMatchObject({ status: 'failed', parseError: '금액을 찾지 못함' })
  })
})

const USD = 'KB국민카드1234승인\n홍*동님\nUSD 12.99\n12/15 14:30\nNETFLIX.COM'

test('a foreign payment gets a KRW amount from that day\'s exchange rate', async () => {
  const { deps, txs, rateAsks } = memDeps([row('r1', { body: USD })], { rate: 1450.25 })
  await processNotifications('h1', deps)
  expect(rateAsks).toEqual(['USD|2026-12-15'])
  expect(txs[0]).toMatchObject({ amount: 18839, original_currency: 'USD', original_amount: 12.99, status: 'pending', memo: 'USD 12.99 · 환율 1,450.25원 적용' })
})

test('if no exchange rate can be found, the amount stays empty to fill in by hand', async () => {
  const { deps, txs } = memDeps([row('r1', { body: USD })], { rate: null })
  await processNotifications('h1', deps)
  expect(txs[0]).toMatchObject({ amount: null, original_currency: 'USD', memo: 'USD 12.99' })
})

test('foreign payments recorded earlier without an amount are filled in', async () => {
  const { deps, priced } = memDeps([], { rate: 9.1, unpriced: [{ id: 't9', original_currency: 'JPY', original_amount: 1200, occurred_at: '2026-12-10T03:00:00Z' }] })
  expect(await processNotifications('h1', deps)).toEqual({ processed: 1 })
  expect(priced).toEqual([{ id: 't9', amount: 10920, memo: 'JPY 1200 · 환율 9.10원 적용' }])
})

test('a foreign payment with KRW in the notice keeps that amount and does not ask for a rate', async () => {
  const { deps, txs, rateAsks } = memDeps([row('r1', { body: 'KB국민카드1234승인\n홍*동님\nUSD 12.99\n원화 18,900원\n12/15 14:30\nNETFLIX.COM' })], { rate: 1450.25 })
  await processNotifications('h1', deps)
  expect(rateAsks).toEqual([])
  expect(txs[0]).toMatchObject({ amount: 18900, original_currency: 'USD', original_amount: 12.99, memo: 'USD 12.99 · 알림의 원화 금액' })
})
