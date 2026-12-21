import { decide, installmentSchedule, type ExistingTx } from './decide'
import type { ParsedPayment, RawNotification } from './parse'

const raw: RawNotification = { id: 'r1', packageName: 'p', title: '', body: '원문', postedAt: '2026-12-15T05:30:20Z', deviceUserId: 'u1' }
const p = (x: Partial<ParsedPayment>): ParsedPayment => ({
  kind: 'approval', issuer: 'kb', amount: 12000, currency: 'KRW', originalAmount: null, merchant: '스타벅스강남점',
  approvedAt: '2026-12-15T05:30:00.000Z', last4: '1234', installmentMonths: 1, approvalNo: null, ...x,
})
const ex = (x: Partial<ExistingTx>): ExistingTx => ({
  id: 't1', cardIssuer: 'kb', last4: '1234', amount: 12000, merchant: '스타벅스강남점', occurredAt: '2026-12-15T05:30:00.000Z',
  approvalNo: null, installmentPlanId: null, ...x,
})

test('same payment from another channel within 3 minutes is a duplicate', () => {
  expect(decide(p({ last4: null, approvedAt: '2026-12-15T05:32:00.000Z' }), raw, [ex({})])).toEqual({ action: 'duplicate', txId: 't1' })
})

test('4 minutes apart is a new payment', () => {
  expect(decide(p({ approvedAt: '2026-12-15T05:34:01.000Z' }), raw, [ex({})]).action).toBe('create')
})

test('different last4 is a new payment', () => {
  expect(decide(p({ last4: '9999' }), raw, [ex({})]).action).toBe('create')
})

test('same approval number is a duplicate regardless of time', () => {
  expect(decide(p({ approvalNo: '777', approvedAt: '2026-12-15T09:00:00.000Z' }), raw, [ex({ approvalNo: '777' })])).toEqual({ action: 'duplicate', txId: 't1' })
})

test('different approval numbers are different payments even if identical otherwise', () => {
  expect(decide(p({ approvalNo: '777' }), raw, [ex({ approvalNo: '778' })]).action).toBe('create')
})

test('create carries pending status and merchant', () => {
  expect(decide(p({}), raw, [])).toEqual({
    action: 'create',
    tx: { occurredAt: '2026-12-15T05:30:00.000Z', amount: 12000, type: 'expense', merchant: '스타벅스강남점', memo: null, status: 'pending',
      installmentSeq: null, approvalNo: null, originalCurrency: null, originalAmount: null },
  })
})

test('cancel removes the original approval', () => {
  expect(decide(p({ kind: 'cancel', approvedAt: '2026-12-16T01:00:00.000Z' }), raw, [ex({ id: 'orig' })])).toEqual({ action: 'cancel', txIds: ['orig'], planId: null })
})

test('cancel of installment targets the plan', () => {
  const recent = [ex({ id: 'i1', amount: 400000, installmentPlanId: 'plan1', merchant: '하이마트' })]
  expect(decide(p({ kind: 'cancel', amount: 1200000, merchant: '하이마트', installmentMonths: 3 }), raw, recent, { planTotals: { plan1: 1200000 } }))
    .toEqual({ action: 'cancel', txIds: [], planId: 'plan1' })
})

test('cancel without original becomes a pending refund', () => {
  expect(decide(p({ kind: 'cancel' }), raw, [])).toMatchObject({
    action: 'createRefund', tx: { type: 'income', amount: 12000, status: 'pending', memo: '카드 취소 환불: 스타벅스강남점' },
  })
})

test('installment approval creates a schedule', () => {
  const d = decide(p({ amount: 100000, installmentMonths: 3, merchant: '하이마트', approvedAt: '2026-01-31T03:00:00.000Z' }), raw, [])
  expect(d.action).toBe('createInstallment')
  if (d.action !== 'createInstallment') return
  expect(d.plan).toEqual({ totalAmount: 100000, months: 3, approvedAt: '2026-01-31T03:00:00.000Z', merchant: '하이마트' })
  expect(d.rows.map((r) => [r.amount, r.status, r.installmentSeq, r.memo])).toEqual([
    [33334, 'pending', 1, '할부 1/3'], [33333, 'confirmed', 2, '할부 2/3'], [33333, 'confirmed', 3, '할부 3/3'],
  ])
})

test('installmentSchedule clamps month end in KST', () => {
  expect(installmentSchedule(100000, 3, '2026-01-31T03:00:00.000Z')).toEqual([
    { seq: 1, amount: 33334, occurredAt: '2026-01-31T03:00:00.000Z' },
    { seq: 2, amount: 33333, occurredAt: '2026-02-28T03:00:00.000Z' },
    { seq: 3, amount: 33333, occurredAt: '2026-03-31T03:00:00.000Z' },
  ])
})

test('foreign currency creates pending without amount', () => {
  expect(decide(p({ amount: null, currency: 'USD', originalAmount: 12.99, merchant: 'NETFLIX.COM' }), raw, [])).toMatchObject({
    action: 'create', tx: { amount: null, status: 'pending', memo: 'USD 12.99', originalCurrency: 'USD', originalAmount: 12.99 },
  })
})

test('failed parse becomes unparsed pending with raw text', () => {
  expect(decide({ kind: 'failed', issuer: 'kb', reason: '금액을 찾지 못함' }, raw, [])).toMatchObject({
    action: 'unparsed', tx: { amount: null, status: 'pending', memo: '원문' },
  })
})

test('ignored stays ignored', () => {
  expect(decide({ kind: 'ignored', reason: 'x' }, raw, [])).toEqual({ action: 'ignore' })
})

// --- 검토 지적 재현 ---
test('second channel of the same cancel is a duplicate, not a refund', () => {
  expect(decide(p({ kind: 'cancel' }), raw, [ex({ id: 'orig', cancelled: true })])).toEqual({ action: 'duplicate', txId: 'orig' })
})

test('cancel only targets notification rows not yet cancelled, preferring live ones', () => {
  expect(decide(p({ kind: 'cancel' }), raw, [ex({ id: 'old', cancelled: true }), ex({ id: 'live' })])).toEqual({ action: 'cancel', txIds: ['live'], planId: null })
})

test('foreign cancel matches original amount', () => {
  const recent = [ex({ id: 'a', amount: null, originalAmount: 9.99, merchant: 'NETFLIX' }), ex({ id: 'b', amount: null, originalAmount: 15.99, merchant: 'NETFLIX' })]
  expect(decide(p({ kind: 'cancel', amount: null, currency: 'USD', originalAmount: 15.99, merchant: 'NETFLIX' }), raw, recent)).toEqual({ action: 'cancel', txIds: ['b'], planId: null })
})

test('a card payment matching an already-recorded fixed expense (same amount, within 3 days) is the same money', () => {
  const rec = ex({ id: 'fx', amount: 17000, merchant: '넷플릭스', occurredAt: '2026-12-14T00:00:00Z', recurring: true, cardIssuer: null })
  expect(decide(p({ amount: 17000, merchant: 'NETFLIX.COM' }), raw, [rec])).toEqual({ action: 'duplicate', txId: 'fx' })
  // 다른 카드사로 정해 둔 고정지출이나 3일 넘게 떨어진 건 다른 돈
  expect(decide(p({ amount: 17000, merchant: 'NETFLIX.COM' }), raw, [{ ...rec, cardIssuer: 'lotte' }]).action).toBe('create')
  expect(decide(p({ amount: 17000, merchant: 'NETFLIX.COM' }), raw, [{ ...rec, occurredAt: '2026-12-08T00:00:00Z' }]).action).toBe('create')
})
