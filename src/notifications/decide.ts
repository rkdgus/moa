import type { TxStatus, TxType } from '../lib/types'
import type { Issuer, ParseResult, RawNotification } from './parse'
import { sameMerchant } from './merchant'

export interface ExistingTx {
  id: string
  cardIssuer: Issuer | null
  last4: string | null
  amount: number | null
  merchant: string | null
  occurredAt: string
  approvalNo: string | null
  installmentPlanId: string | null
  /** 이미 취소 처리된 내역 */
  cancelled?: boolean
  /** 외화 결제의 원래 금액 */
  originalAmount?: number | null
  /** 은행 알림으로 생긴 내역의 은행 */
  bank?: string | null
  type?: TxType
  /** 고정지출로 자동 기록된 내역 */
  recurring?: boolean
}

/** 고정지출은 정한 날 앞뒤 3일 안의 같은 금액 결제를 같은 돈으로 본다 (자동이체·정기결제 날짜가 조금씩 밀림) */
export const RECURRING_WINDOW_MS = 3 * 24 * 3600 * 1000

/** 이미 기록된 고정지출 중 이 결제와 같은 돈. cardIssuer 가 주어지면 그 카드사이거나 카드가 정해지지 않은 것만 */
export function matchRecurring(recent: ExistingTx[], amount: number | null, atIso: string, cardIssuer: string | null): ExistingTx | undefined {
  if (amount === null) return undefined
  const at = Date.parse(atIso)
  return recent.find((e) =>
    e.recurring && !e.cancelled && e.amount === amount &&
    Math.abs(Date.parse(e.occurredAt) - at) <= RECURRING_WINDOW_MS &&
    (!e.cardIssuer || e.cardIssuer === cardIssuer))
}

export interface NewNotificationTx {
  occurredAt: string
  amount: number | null
  type: TxType
  merchant: string | null
  memo: string | null
  status: TxStatus
  installmentSeq: number | null
  approvalNo: string | null
  originalCurrency: string | null
  originalAmount: number | null
}

export type Decision =
  | { action: 'ignore' }
  | { action: 'duplicate'; txId: string }
  | { action: 'create'; tx: NewNotificationTx }
  | { action: 'createInstallment'; plan: { totalAmount: number; months: number; approvedAt: string; merchant: string }; rows: NewNotificationTx[] }
  | { action: 'cancel'; txIds: string[]; planId: string | null }
  | { action: 'createRefund'; tx: NewNotificationTx }
  | { action: 'unparsed'; tx: NewNotificationTx }

export interface DecideOptions {
  /** 할부 계획 id → 총액 (할부 내역은 회차 금액만 가지므로) */
  planTotals?: Record<string, number>
}

export const DUPLICATE_WINDOW_MS = 3 * 60 * 1000
const CANCEL_LOOKBACK_MS = 60 * 24 * 3600 * 1000
const KST_MS = 9 * 3600 * 1000

export const base = (p: Partial<NewNotificationTx> & Pick<NewNotificationTx, 'occurredAt'>): NewNotificationTx => ({
  amount: null, type: 'expense', merchant: null, memo: null, status: 'pending', installmentSeq: null,
  approvalNo: null, originalCurrency: null, originalAmount: null, ...p,
})

/** 총액을 개월로 나눈 회차 (나머지는 첫 달), k번째 달은 승인일 + k개월 (KST 말일 보정) */
export function installmentSchedule(totalAmount: number, months: number, approvedAt: string): Array<{ seq: number; amount: number; occurredAt: string }> {
  const each = Math.floor(totalAmount / months)
  const first = totalAmount - each * (months - 1)
  const k = new Date(new Date(approvedAt).getTime() + KST_MS)
  return Array.from({ length: months }, (_, i) => {
    const y = k.getUTCFullYear()
    const m = k.getUTCMonth() + i
    const lastDay = new Date(Date.UTC(y, m + 1, 0)).getUTCDate()
    const day = Math.min(k.getUTCDate(), lastDay)
    const t = Date.UTC(y, m, day, k.getUTCHours(), k.getUTCMinutes(), k.getUTCSeconds(), k.getUTCMilliseconds()) - KST_MS
    return { seq: i + 1, amount: i === 0 ? first : each, occurredAt: new Date(t).toISOString() }
  })
}

function sameCard(issuer: Issuer, last4: string | null, e: ExistingTx) {
  return e.cardIssuer === issuer && (!last4 || !e.last4 || last4 === e.last4)
}

export function decide(parsed: ParseResult, raw: RawNotification, recent: ExistingTx[], opts: DecideOptions = {}): Decision {
  if (parsed.kind === 'ignored') return { action: 'ignore' }
  if (parsed.kind === 'failed') {
    return { action: 'unparsed', tx: base({ occurredAt: raw.postedAt, memo: [raw.title, raw.body].filter(Boolean).join('\n') }) }
  }

  const totalOf = (e: ExistingTx) => (e.installmentPlanId ? opts.planTotals?.[e.installmentPlanId] ?? null : e.amount)
  const at = new Date(parsed.approvedAt).getTime()

  // 금액 비교: 원화가 있으면 원화(할부는 총액), 외화만 있으면 원래 금액
  const sameAmount = (e: ExistingTx) =>
    parsed.amount !== null ? totalOf(e) === parsed.amount : e.amount === null && e.originalAmount === parsed.originalAmount

  if (parsed.kind === 'cancel') {
    const matches = recent
      .filter((e) => sameCard(parsed.issuer, parsed.last4, e) && sameAmount(e) && !!e.merchant && sameMerchant(e.merchant, parsed.merchant))
      .filter((e) => {
        const t = new Date(e.occurredAt).getTime()
        return t <= at + DUPLICATE_WINDOW_MS && t >= at - CANCEL_LOOKBACK_MS
      })
      .sort((a, b) => b.occurredAt.localeCompare(a.occurredAt))
    const live = matches.filter((e) => !e.cancelled)
    const plan = live.find((e) => e.installmentPlanId)
    if (plan) return { action: 'cancel', txIds: [], planId: plan.installmentPlanId }
    if (live[0]) return { action: 'cancel', txIds: [live[0].id], planId: null }
    // 같은 취소가 다른 채널로 이미 처리됨
    if (matches[0]) return { action: 'duplicate', txId: matches[0].id }
    return {
      action: 'createRefund',
      tx: base({ occurredAt: parsed.approvedAt, amount: parsed.amount, type: 'income', merchant: parsed.merchant || null, memo: `카드 취소 환불: ${parsed.merchant}`, approvalNo: parsed.approvalNo }),
    }
  }

  // 이미 고정지출로 기록된 정기결제
  const fixed = matchRecurring(recent, parsed.amount, parsed.approvedAt, parsed.issuer)
  if (fixed) return { action: 'duplicate', txId: fixed.id }

  // 승인: 같은 결제가 다른 채널·기기로 이미 들어왔는지
  const dup = recent.find((e) => {
    if (!sameCard(parsed.issuer, parsed.last4, e)) return false
    if (parsed.approvalNo && e.approvalNo) return parsed.approvalNo === e.approvalNo
    return (
      sameAmount(e) &&
      !!e.merchant && sameMerchant(e.merchant, parsed.merchant) &&
      Math.abs(new Date(e.occurredAt).getTime() - at) <= DUPLICATE_WINDOW_MS
    )
  })
  if (dup) return { action: 'duplicate', txId: dup.id }

  if (parsed.amount !== null && parsed.installmentMonths > 1) {
    const n = parsed.installmentMonths
    return {
      action: 'createInstallment',
      plan: { totalAmount: parsed.amount, months: n, approvedAt: parsed.approvedAt, merchant: parsed.merchant },
      rows: installmentSchedule(parsed.amount, n, parsed.approvedAt).map((s) =>
        base({
          occurredAt: s.occurredAt, amount: s.amount, merchant: parsed.merchant || null, memo: `할부 ${s.seq}/${n}`,
          status: s.seq === 1 ? 'pending' : 'confirmed', installmentSeq: s.seq, approvalNo: s.seq === 1 ? parsed.approvalNo : null,
        }),
      ),
    }
  }

  const foreign = parsed.amount === null
  return {
    action: 'create',
    tx: base({
      occurredAt: parsed.approvedAt,
      amount: parsed.amount,
      merchant: parsed.merchant || null,
      memo: foreign ? `${parsed.currency} ${parsed.originalAmount}` : null,
      approvalNo: parsed.approvalNo,
      originalCurrency: foreign ? parsed.currency : null,
      originalAmount: foreign ? parsed.originalAmount : null,
    }),
  }
}
