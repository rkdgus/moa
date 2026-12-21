import { monthlyTrend, categoryShare, memberSpend } from './stats'
import { cat, tx } from '../test-utils'

test('monthlyTrend buckets by KST month and fills empty months', () => {
  const txs = [
    tx({ occurred_at: '2026-12-31T14:30:00Z', amount: 1000 }), // 12/31 23:30 KST
    tx({ occurred_at: '2026-12-31T15:30:00Z', amount: 2000 }), // 1/1 00:30 KST
    tx({ occurred_at: '2026-10-05T00:00:00Z', amount: 500000, type: 'income' }),
  ]
  expect(monthlyTrend(txs, ['2026-10', '2026-11', '2026-12', '2027-01'])).toEqual([
    { ym: '2026-10', income: 500000, expense: 0 },
    { ym: '2026-11', income: 0, expense: 0 },
    { ym: '2026-12', income: 0, expense: 1000 },
    { ym: '2027-01', income: 0, expense: 2000 },
  ])
})

test('categoryShare sorts desc, labels null as 미분류, ratios sum to 1', () => {
  const cats = [cat('food', '식비'), cat('cafe', '카페')]
  const txs = [
    tx({ category_id: 'cafe', amount: 1000 }),
    tx({ category_id: 'food', amount: 6000 }),
    tx({ category_id: null, amount: 3000 }),
    tx({ category_id: 'food', amount: 99999, type: 'income' }),
  ]
  const r = categoryShare(txs, cats)
  expect(r.map((x) => [x.name, x.amount])).toEqual([['식비', 6000], ['미분류', 3000], ['카페', 1000]])
  expect(r.reduce((s, x) => s + x.ratio, 0)).toBeCloseTo(1)
  expect(categoryShare([], cats)).toEqual([])
})

test('memberSpend counts expenses only', () => {
  const members = [
    { household_id: 'h1', user_id: 'a', role: 'owner' as const, display_name: '엄마' },
    { household_id: 'h1', user_id: 'b', role: 'member' as const, display_name: '아빠' },
  ]
  const txs = [
    tx({ author_id: 'a', amount: 100 }),
    tx({ author_id: 'b', amount: 300 }),
    tx({ author_id: 'b', amount: 5000, type: 'income' }),
  ]
  expect(memberSpend(txs, members)).toEqual([
    { userId: 'b', name: '아빠', amount: 300 },
    { userId: 'a', name: '엄마', amount: 100 },
  ])
})

test('null amounts are skipped everywhere in stats', () => {
  const txs = [tx({ amount: 1000, category_id: 'food' }), tx({ amount: null, status: 'pending', category_id: 'food' })]
  expect(monthlyTrend(txs, ['2026-12'])).toEqual([{ ym: '2026-12', income: 0, expense: 1000 }])
  expect(categoryShare(txs, [cat('food', '식비')])).toEqual([{ categoryId: 'food', name: '식비', amount: 1000, ratio: 1 }])
  const members = [{ household_id: 'h1', user_id: 'u-mom', role: 'owner' as const, display_name: '엄마' }]
  expect(memberSpend(txs, members)).toEqual([{ userId: 'u-mom', name: '엄마', amount: 1000 }])
})

import { cardGoalProgress, cardLabel, paymentMethodShare, paymentLabel } from './stats'
import type { Card, Transaction } from './types'

const card = (p: Partial<Card>): Card => ({ id: 'k1', household_id: 'h1', owner_id: null, issuer: 'kb', last4: null, nickname: null, ...p })

test('cardLabel prefers nickname, else issuer name with last4', () => {
  expect(cardLabel(card({ nickname: '엄마카드' }))).toBe('엄마카드')
  expect(cardLabel(card({ last4: '1234' }))).toBe('국민카드 1234')
  expect(cardLabel(card({ issuer: 'samsung' }))).toBe('삼성카드')
})

test('paymentMethodShare groups by card, issuer, cash and unknown, largest first', () => {
  const cards = [card({ id: 'k1', issuer: 'kb' }), card({ id: 's1', issuer: 'samsung', nickname: '아빠카드' })]
  const txs = [
    tx({ amount: 30000, payment_method: 'card', card_id: 'k1', card_issuer: 'kb' }),
    tx({ amount: 20000, payment_method: 'card', card_id: 's1', card_issuer: 'samsung' }),
    tx({ amount: 10000, payment_method: 'card', card_id: 'k1', card_issuer: 'kb' }),
    tx({ amount: 5000, payment_method: 'cash' }),
    tx({ amount: 15000 }),
    tx({ amount: 900000, type: 'income', payment_method: 'cash' }),
  ]
  expect(paymentMethodShare(txs, cards)).toEqual([
    { key: 'card:k1', label: '국민카드', amount: 40000, ratio: 0.5 },
    { key: 'card:s1', label: '아빠카드', amount: 20000, ratio: 0.25 },
    { key: 'none', label: '미지정', amount: 15000, ratio: 0.1875 },
    { key: 'cash', label: '현금', amount: 5000, ratio: 0.0625 },
  ])
})

test('deleted card falls back to issuer', () => {
  const txs = [
    tx({ amount: 7000, payment_method: 'card', card_id: 'gone', card_issuer: 'hyundai' }),
    tx({ amount: 3000, payment_method: 'card', card_id: 'gone2', card_issuer: null }),
  ]
  expect(paymentMethodShare(txs, []).map((r) => [r.key, r.label, r.amount])).toEqual([
    ['issuer:hyundai', '현대카드', 7000],
    ['none', '미지정', 3000],
  ])
})

test('skips cancelled and null amounts', () => {
  const txs = [
    tx({ amount: 7000, payment_method: 'cash' }),
    tx({ amount: 9000, payment_method: 'cash', cancelled_at: '2026-12-10T00:00:00Z' }),
    tx({ amount: null, payment_method: 'cash' }),
  ]
  expect(paymentMethodShare(txs, [])).toEqual([{ key: 'cash', label: '현금', amount: 7000, ratio: 1 }])
})

describe('paymentLabel', () => {
  const cards: Card[] = [{ id: 'c1', household_id: 'h', owner_id: 'u', issuer: 'kb', last4: '1234', nickname: null } as Card]
  const base = { type: 'expense', amount: 1000 } as unknown as Transaction
  it('names card, issuer fallback, cash, unknown', () => {
    expect(paymentLabel({ ...base, card_id: 'c1', card_issuer: 'kb', payment_method: 'card' }, cards)).toBe('국민카드 1234')
    expect(paymentLabel({ ...base, card_id: 'gone', card_issuer: 'shinhan', payment_method: 'card' }, cards)).toBe('신한카드')
    expect(paymentLabel({ ...base, payment_method: 'cash' }, cards)).toBe('현금')
    expect(paymentLabel({ ...base, payment_method: null }, cards)).toBeNull()
  })
})

test('bank account payments are labeled by bank', () => {
  expect(paymentLabel(tx({ amount: 35000, payment_method: 'bank', bank: 'nh' }), [])).toBe('NH농협은행')
  expect(paymentMethodShare([tx({ amount: 35000, payment_method: 'bank', bank: 'nh' })], [])).toEqual([{ key: 'bank:nh', label: 'NH농협은행', amount: 35000, ratio: 1 }])
})

test('cardGoalProgress: spend toward each card’s monthly target', () => {
  const cards = [
    card({ id: 'l1', issuer: 'lotte', monthly_goal: 300000 }),
    card({ id: 'n1', issuer: 'nh', monthly_goal: 100000 }),
    card({ id: 'k1', issuer: 'kb' }), // 목표 없음 → 빠진다
  ]
  const txs = [
    tx({ amount: 100000, payment_method: 'card', card_id: 'l1', card_issuer: 'lotte' }),
    tx({ amount: 40400, payment_method: 'card', card_id: null, card_issuer: 'lotte' }), // 카드 등록 전 내역: 그 카드사 카드가 하나뿐이면 그 카드
    tx({ amount: 9999, payment_method: 'card', card_id: 'l1', card_issuer: 'lotte', cancelled_at: '2026-12-02T00:00:00Z' }),
    tx({ amount: 120000, payment_method: 'card', card_id: 'n1', card_issuer: 'nh' }),
    tx({ amount: 5000, type: 'income', payment_method: 'card', card_id: 'n1', card_issuer: 'nh' }),
  ]
  expect(cardGoalProgress(txs, cards)).toEqual([
    { cardId: 'l1', label: '롯데카드', spent: 140400, goal: 300000, ratio: 0.468, remaining: 159600 },
    { cardId: 'n1', label: '농협카드', spent: 120000, goal: 100000, ratio: 1.2, remaining: 0 },
  ])
})

test('payments from before a card was registered join that card when it is the only one of its issuer', () => {
  const cards = [card({ id: 'l1', issuer: 'lotte' })]
  const txs = [
    tx({ amount: 100000, payment_method: 'card', card_id: 'l1', card_issuer: 'lotte' }),
    tx({ amount: 40000, payment_method: 'card', card_id: null, card_issuer: 'lotte' }),
    tx({ amount: 10000, payment_method: 'card', card_id: null, card_issuer: 'nh' }),
  ]
  expect(paymentMethodShare(txs, cards).map((r) => [r.key, r.amount])).toEqual([['card:l1', 140000], ['issuer:nh', 10000]])
})
