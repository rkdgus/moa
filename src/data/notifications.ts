import { supabase } from '../lib/supabase'
import type { Card, TxStatus, TxType } from '../lib/types'
import { parseNotification, type Issuer, type RawNotification } from '../notifications/parse'
import { decide, type ExistingTx, type NewNotificationTx } from '../notifications/decide'
import { normalizeMerchant } from '../notifications/merchant'
import { decideBank, parseBankNotification, type Bank } from '../notifications/bank'
import { fetchKrwRate, fxMemo } from '../lib/fx'
import { toKstDate } from '../lib/month'

export type RawRow = RawNotification

export interface TxInsert {
  household_id: string
  occurred_at: string
  amount: number | null
  type: TxType
  category_id: string | null
  memo: string | null
  merchant: string | null
  author_id: string | null
  source: 'notification'
  status: TxStatus
  card_id: string | null
  card_issuer: Issuer | null
  payment_method: 'card' | 'bank'
  /** 은행 알림으로 생긴 내역의 은행 */
  bank?: Bank | null
  card_last4: string | null
  raw_notification_id: string | null
  approval_no: string | null
  installment_plan_id: string | null
  installment_seq: number | null
  original_currency: string | null
  original_amount: number | null
}

export interface PlanInsert {
  household_id: string
  card_id: string | null
  merchant: string
  total_amount: number
  months: number
  approved_at: string
}

export interface RawMark {
  status: 'new' | 'parsed' | 'ignored' | 'failed'
  transactionId?: string | null
  parseError?: string | null
}

/** 처리기가 쓰는 저장소 작업 (테스트에서는 메모리 구현으로 바꾼다) */
export interface ProcessorDeps {
  claim(householdId: string): Promise<RawRow[]>
  recentTxs(householdId: string, sinceIso: string): Promise<ExistingTx[]>
  planTotals(planIds: string[]): Promise<Record<string, number>>
  cards(householdId: string): Promise<Card[]>
  merchantRules(householdId: string): Promise<Map<string, string>>
  insertPlan(plan: PlanInsert): Promise<string>
  insertTxs(rows: TxInsert[]): Promise<string[]>
  /** 내역을 지우지 않고 취소 표시 (합계·목록에서 빠진다) */
  cancelTxs(ids: string[], nowIso: string): Promise<void>
  /** 할부 계획과 모든 회차에 취소 표시 */
  cancelPlan(planId: string, nowIso: string): Promise<void>
  markRaw(id: string, mark: RawMark): Promise<void>
  /** 외화 1단위의 원화 환율 (그 날짜 "2026-12-15"), 모르면 null */
  krwRate(currency: string, ymd: string): Promise<number | null>
  /** 금액 없이 기록된 외화 결제 (예전에 환율 없이 들어온 것) */
  unpricedForeign(householdId: string): Promise<Array<{ id: string; original_currency: string; original_amount: number; occurred_at: string }>>
  setPrice(id: string, amount: number, memo: string): Promise<void>
}

/** 외화 결제에 그날 환율로 원화 금액을 채운다. 환율을 못 구하면 그대로 둔다 */
async function priceForeign(r: TxInsert, deps: ProcessorDeps): Promise<TxInsert> {
  if (r.amount !== null || !r.original_currency || r.original_amount === null) return r
  const rate = await deps.krwRate(r.original_currency, toKstDate(r.occurred_at)).catch(() => null)
  if (!rate) return r
  const amount = Math.round(r.original_amount * rate)
  return amount > 0 ? { ...r, amount, memo: fxMemo(r.original_currency, r.original_amount, rate) } : r
}

/** 예전에 금액 없이 들어온 외화 결제를 채운다. 채운 개수 */
async function backfillForeign(householdId: string, deps: ProcessorDeps): Promise<number> {
  let n = 0
  for (const t of await deps.unpricedForeign(householdId)) {
    const rate = await deps.krwRate(t.original_currency, toKstDate(t.occurred_at)).catch(() => null)
    const amount = rate ? Math.round(Number(t.original_amount) * rate) : 0
    if (!rate || amount <= 0) continue
    await deps.setPrice(t.id, amount, fxMemo(t.original_currency, Number(t.original_amount), rate))
    n++
  }
  return n
}

const LOOKBACK_MS = 61 * 24 * 3600 * 1000

function findCard(cards: Card[], issuer: Issuer, last4: string | null): Card | null {
  const sameIssuer = cards.filter((c) => c.issuer === issuer)
  if (last4) {
    const exact = sameIssuer.find((c) => c.last4 === last4)
    if (exact) return exact
  }
  // 끝 4자리로 못 찾으면, 그 카드사 카드가 한 장뿐이고 번호가 서로 어긋나지 않을 때만 그 카드로 본다
  const only = sameIssuer.length === 1 ? sameIssuer[0] : null
  return only && (!last4 || !only.last4) ? only : null
}

export async function processNotifications(householdId: string, deps: ProcessorDeps = supabaseDeps): Promise<{ processed: number }> {
  const filled = await backfillForeign(householdId, deps).catch(() => 0)
  const raws = await deps.claim(householdId)
  if (raws.length === 0) return { processed: filled }

  const now = new Date().toISOString()
  const recent = await deps.recentTxs(householdId, new Date(Date.now() - LOOKBACK_MS).toISOString())
  const planTotals = await deps.planTotals([...new Set(recent.map((r) => r.installmentPlanId).filter((x): x is string => !!x))])
  const cards = await deps.cards(householdId)
  const rules = await deps.merchantRules(householdId)

  for (const raw of raws) {
    try {
      // 은행 입출금 알림은 따로 처리한다
      const bankParsed = parseBankNotification(raw)
      if (bankParsed) {
        const bankRow = (tx: NewNotificationTx): TxInsert => ({
          household_id: householdId, occurred_at: tx.occurredAt, amount: tx.amount, type: tx.type,
          category_id: tx.merchant ? rules.get(normalizeMerchant(tx.merchant)) ?? null : null,
          memo: tx.memo, merchant: tx.merchant, author_id: raw.deviceUserId, source: 'notification', status: tx.status,
          card_id: null, card_issuer: null, payment_method: 'bank', bank: bankParsed.bank, card_last4: null,
          raw_notification_id: raw.id, approval_no: null, installment_plan_id: null, installment_seq: null,
          original_currency: null, original_amount: null,
        })
        const insertBank = async (r: TxInsert) => {
          const [id] = await deps.insertTxs([r])
          recent.push({
            id, cardIssuer: null, last4: null, amount: r.amount, merchant: r.merchant, occurredAt: r.occurred_at,
            approvalNo: null, installmentPlanId: null, cancelled: false, bank: r.bank ?? null, type: r.type,
          })
          return id
        }
        if (bankParsed.kind === 'ignored') {
          await deps.markRaw(raw.id, { status: 'ignored', parseError: bankParsed.reason })
        } else if (bankParsed.kind === 'failed') {
          const id = await insertBank(bankRow({
            occurredAt: raw.postedAt, amount: null, type: 'expense', merchant: null, memo: [raw.title, raw.body].filter(Boolean).join('\n'),
            status: 'pending', installmentSeq: null, approvalNo: null, originalCurrency: null, originalAmount: null,
          }))
          await deps.markRaw(raw.id, { status: 'failed', transactionId: id, parseError: bankParsed.reason })
        } else {
          const d = decideBank(bankParsed, recent)
          if (d.action === 'ignore') await deps.markRaw(raw.id, { status: 'ignored', parseError: d.reason })
          else if (d.action === 'duplicate') await deps.markRaw(raw.id, { status: 'parsed', transactionId: d.txId })
          else await deps.markRaw(raw.id, { status: 'parsed', transactionId: await insertBank(bankRow(d.tx)) })
        }
        continue
      }

      const parsed = parseNotification(raw)
      const d = decide(parsed, raw, recent, { planTotals })
      const issuer = parsed.kind === 'ignored' ? null : parsed.issuer
      const last4 = parsed.kind === 'approval' || parsed.kind === 'cancel' ? parsed.last4 : null
      const card = issuer ? findCard(cards, issuer, last4) : null

      const toRow = (tx: NewNotificationTx, rawId: string | null, planId: string | null): TxInsert => ({
        household_id: householdId,
        occurred_at: tx.occurredAt,
        amount: tx.amount,
        type: tx.type,
        category_id: tx.merchant && tx.type === 'expense' ? rules.get(normalizeMerchant(tx.merchant)) ?? null : null,
        memo: tx.memo,
        merchant: tx.merchant,
        author_id: card?.owner_id ?? raw.deviceUserId,
        source: 'notification',
        status: tx.status,
        card_id: card?.id ?? null,
        card_issuer: issuer!,
        payment_method: 'card',
        card_last4: last4 ?? card?.last4 ?? null,
        raw_notification_id: rawId,
        approval_no: tx.approvalNo,
        installment_plan_id: planId,
        installment_seq: tx.installmentSeq,
        original_currency: tx.originalCurrency,
        original_amount: tx.originalAmount,
      })
      const remember = (id: string, row: TxInsert) =>
        recent.push({
          id, cardIssuer: row.card_issuer, last4: row.card_last4, amount: row.amount, merchant: row.merchant,
          occurredAt: row.occurred_at, approvalNo: row.approval_no, installmentPlanId: row.installment_plan_id,
          cancelled: false, originalAmount: row.original_amount,
        })

      switch (d.action) {
        case 'ignore':
          await deps.markRaw(raw.id, { status: 'ignored', parseError: parsed.kind === 'ignored' ? parsed.reason : null })
          break
        case 'duplicate':
          await deps.markRaw(raw.id, { status: 'parsed', transactionId: d.txId })
          break
        case 'create':
        case 'createRefund':
        case 'unparsed': {
          const r = await priceForeign(toRow(d.tx, raw.id, null), deps)
          const [id] = await deps.insertTxs([r])
          remember(id, r)
          await deps.markRaw(raw.id, d.action === 'unparsed'
            ? { status: 'failed', transactionId: id, parseError: parsed.kind === 'failed' ? parsed.reason : null }
            : { status: 'parsed', transactionId: id })
          break
        }
        case 'createInstallment': {
          const planId = await deps.insertPlan({
            household_id: householdId, card_id: card?.id ?? null, merchant: d.plan.merchant,
            total_amount: d.plan.totalAmount, months: d.plan.months, approved_at: d.plan.approvedAt,
          })
          planTotals[planId] = d.plan.totalAmount
          const rows = d.rows.map((tx, i) => toRow(tx, i === 0 ? raw.id : null, planId))
          const ids = await deps.insertTxs(rows)
          remember(ids[0], rows[0])
          await deps.markRaw(raw.id, { status: 'parsed', transactionId: ids[0] })
          break
        }
        case 'cancel': {
          if (d.txIds.length) await deps.cancelTxs(d.txIds, now)
          if (d.planId) await deps.cancelPlan(d.planId, now)
          for (const e of recent) {
            if (d.txIds.includes(e.id) || (d.planId && e.installmentPlanId === d.planId)) e.cancelled = true
          }
          await deps.markRaw(raw.id, { status: 'parsed' })
          break
        }
      }
    } catch {
      // 일시적 오류: 다음에 다시 처리되도록 되돌린다
      await deps.markRaw(raw.id, { status: 'new' }).catch(() => {})
    }
  }
  return { processed: raws.length + filled }
}

function check<T>(r: { data: T; error: { message: string } | null }): T {
  if (r.error) throw new Error(r.error.message)
  return r.data
}

export const supabaseDeps: ProcessorDeps = {
  krwRate: (currency, ymd) => fetchKrwRate(currency, ymd),
  async unpricedForeign(householdId) {
    const rows = check(await supabase.from('transactions').select('id, original_currency, original_amount, occurred_at')
      .eq('household_id', householdId).is('amount', null).is('cancelled_at', null)
      .not('original_currency', 'is', null).not('original_amount', 'is', null).limit(50)) as Array<{ id: string; original_currency: string; original_amount: number; occurred_at: string }>
    return rows.map((r) => ({ ...r, original_amount: Number(r.original_amount) }))
  },
  async setPrice(id, amount, memo) {
    // 그새 사람이 금액을 넣었으면 덮어쓰지 않는다
    check(await supabase.from('transactions').update({ amount, memo }).eq('id', id).is('amount', null))
  },
  async claim(householdId) {
    const rows = check(await supabase.rpc('claim_notifications', { p_household_id: householdId })) as Array<Record<string, string | null>>
    return (rows ?? []).map((r) => ({
      id: r.id!, packageName: r.package_name!, title: r.title ?? '', body: r.body!, postedAt: r.posted_at!, deviceUserId: r.device_user_id,
    }))
  },
  async recentTxs(householdId, sinceIso) {
    const rows = check(await supabase.from('transactions')
      .select('id, card_issuer, card_last4, amount, merchant, occurred_at, approval_no, installment_plan_id, cancelled_at, original_amount, bank, type')
      .eq('household_id', householdId).eq('source', 'notification').gte('occurred_at', sinceIso)) as unknown as Array<{
        id: string; card_issuer: Issuer | null; card_last4: string | null; amount: number | null; merchant: string | null
        occurred_at: string; approval_no: string | null; installment_plan_id: string | null; cancelled_at: string | null; original_amount: number | null
        bank: string | null; type: TxType
      }>
    return (rows ?? []).map((r) => ({
      id: r.id, cardIssuer: r.card_issuer, last4: r.card_last4, amount: r.amount, merchant: r.merchant,
      occurredAt: r.occurred_at, approvalNo: r.approval_no, installmentPlanId: r.installment_plan_id,
      cancelled: r.cancelled_at !== null, originalAmount: r.original_amount === null ? null : Number(r.original_amount),
      bank: r.bank, type: r.type,
    }))
  },
  async planTotals(planIds) {
    if (planIds.length === 0) return {}
    const rows = check(await supabase.from('installment_plans').select('id, total_amount').in('id', planIds)) as Array<{ id: string; total_amount: number }>
    return Object.fromEntries(rows.map((r) => [r.id, r.total_amount]))
  },
  async cards(householdId) {
    return check(await supabase.from('cards').select('id, household_id, owner_id, issuer, last4, nickname').eq('household_id', householdId)) as Card[]
  },
  async merchantRules(householdId) {
    const rows = check(await supabase.from('merchant_rules').select('merchant_key, category_id').eq('household_id', householdId)) as Array<{ merchant_key: string; category_id: string }>
    return new Map(rows.map((r) => [r.merchant_key, r.category_id]))
  },
  async insertPlan(plan) {
    return (check(await supabase.from('installment_plans').insert(plan).select('id').single()) as { id: string }).id
  },
  async insertTxs(rows) {
    const out = check(await supabase.from('transactions').insert(rows).select('id, installment_seq')) as Array<{ id: string; installment_seq: number | null }>
    return [...out].sort((a, b) => (a.installment_seq ?? 0) - (b.installment_seq ?? 0)).map((r) => r.id)
  },
  async cancelTxs(ids, nowIso) {
    check(await supabase.from('transactions').update({ cancelled_at: nowIso }).in('id', ids))
  },
  async cancelPlan(planId, nowIso) {
    check(await supabase.from('transactions').update({ cancelled_at: nowIso }).eq('installment_plan_id', planId))
    check(await supabase.from('installment_plans').update({ cancelled_at: nowIso }).eq('id', planId))
  },
  async markRaw(id, mark) {
    check(await supabase.from('raw_notifications').update({
      status: mark.status,
      transaction_id: mark.transactionId ?? null,
      parse_error: mark.parseError ?? null,
      claimed_at: mark.status === 'new' ? null : undefined,
    }).eq('id', id))
  },
}

export async function ingestNotification(householdId: string, packageName: string, title: string, body: string, postedAt: string): Promise<string> {
  const { data, error } = await supabase.rpc('ingest_notification', {
    p_household_id: householdId, p_package: packageName, p_title: title, p_body: body, p_posted_at: postedAt,
  })
  if (error) throw new Error(error.message)
  return data as string
}

export interface RawNotificationRow {
  id: string
  package_name: string
  title: string
  body: string
  posted_at: string
  status: string
  parse_error: string | null
  transaction_id: string | null
}

export async function listRecentRawNotifications(householdId: string, limit = 20): Promise<RawNotificationRow[]> {
  return check(await supabase.from('raw_notifications')
    .select('id, package_name, title, body, posted_at, status, parse_error, transaction_id')
    .eq('household_id', householdId).order('received_at', { ascending: false }).limit(limit)) as RawNotificationRow[]
}
