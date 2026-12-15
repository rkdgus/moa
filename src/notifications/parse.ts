export type Issuer = 'samsung' | 'lotte' | 'kb' | 'nh'

export const ISSUER_NAMES: Record<Issuer, string> = { samsung: '삼성카드', lotte: '롯데카드', kb: '국민카드', nh: '농협카드' }

export interface RawNotification {
  id: string
  packageName: string
  title: string
  body: string
  postedAt: string
  deviceUserId: string | null
}

export interface ParsedPayment {
  kind: 'approval' | 'cancel'
  issuer: Issuer
  amount: number | null
  currency: string
  originalAmount: number | null
  merchant: string
  approvedAt: string
  last4: string | null
  installmentMonths: number
  approvalNo: string | null
}

export type ParseResult =
  | { kind: 'ignored'; reason: string }
  | { kind: 'failed'; issuer: Issuer; reason: string }
  | ParsedPayment

export const KAKAO_PACKAGE = 'com.kakao.talk'

const ISSUER_PATTERNS: Array<[Issuer, RegExp]> = [
  ['samsung', /삼성\s*카드/],
  ['lotte', /롯데\s*카드/],
  ['kb', /KB\s*국민|국민\s*카드|KB\s*카드/i],
  ['nh', /NH\s*(농협)?\s*카드|농협\s*카드|NH\s*pay/i],
]

const KST_MS = 9 * 3600 * 1000

function detectIssuer(text: string): Issuer | null {
  for (const [issuer, re] of ISSUER_PATTERNS) if (re.test(text)) return issuer
  return null
}

/** "12/15 14:30" → 받은 시각과 가장 가까운 해로 연도를 정한다 */
function parseDateTime(text: string, postedAt: string): { iso: string; index: number; length: number } | null {
  const m = /(\d{1,2})\/(\d{1,2})\s+(\d{1,2}):(\d{2})/.exec(text)
  if (!m) return null
  const [, mo, d, h, mi] = m.map(Number) as unknown as number[]
  const posted = new Date(postedAt).getTime()
  const year = new Date(posted + KST_MS).getUTCFullYear()
  let best = 0
  for (const y of [year - 1, year, year + 1]) {
    const t = Date.UTC(y, mo - 1, d, h, mi) - KST_MS
    if (!best || Math.abs(t - posted) < Math.abs(best - posted)) best = t
  }
  return { iso: new Date(best).toISOString(), index: m.index, length: m[0].length }
}

const TAIL_CUT = /(총\s*)?누적|잔여|잔액|승인번호|사용가능/

function cleanMerchant(s: string): string {
  const cut = s.split(TAIL_CUT)[0]
  const line = cut.split('\n').map((l) => l.trim()).find((l) => l.length > 0) ?? ''
  return line.replace(/\s+/g, ' ').trim()
}

export function parseNotification(n: RawNotification): ParseResult {
  const text = n.body.replace(/\[Web발신\]/g, '').trim()
  const all = `${n.title}\n${text}`
  const issuer = detectIssuer(all)
  const isPayment = /승인|취소|결제/.test(text)

  if (!issuer) return { kind: 'ignored', reason: '카드사 알림이 아님' }
  if (!isPayment) return { kind: 'ignored', reason: '결제 알림이 아님' }

  const kind: ParsedPayment['kind'] = /취소/.test(text) ? 'cancel' : 'approval'
  const withoutTotals = text.replace(/(총\s*)?누적\s*[\d,]+\s*원|잔여\s*[\d,]+\s*원|잔액\s*[\d,]+\s*원/g, '')

  const krw = /([\d,]+)\s*원/.exec(withoutTotals)
  const foreign = /(USD|US\$|EUR|JPY|CNY|GBP)\s*([\d,]+(?:\.\d+)?)/i.exec(withoutTotals) ?? /\$\s*([\d,]+(?:\.\d+)?)/.exec(withoutTotals)
  const amount = krw ? Number(krw[1].replace(/,/g, '')) : null
  if ((amount === null || amount <= 0) && !foreign) return { kind: 'failed', issuer, reason: '금액을 찾지 못함' }

  let currency = 'KRW'
  let originalAmount: number | null = null
  if (!krw && foreign) {
    currency = foreign.length === 3 ? foreign[1].toUpperCase().replace('US$', 'USD') : 'USD'
    originalAmount = Number((foreign.length === 3 ? foreign[2] : foreign[1]).replace(/,/g, ''))
  }

  const inst = /(\d{1,2})\s*개월/.exec(text)
  const installmentMonths = inst ? Math.max(1, Number(inst[1])) : 1
  const last4 = /(?:^|[^\d,/:])(\d{4})\)?\s*(?:승인|취소)/.exec(text)?.[1] ?? null
  const approvalNo = /승인번호\s*:?\s*(\d{4,})/.exec(text)?.[1] ?? null

  const dt = parseDateTime(text, n.postedAt)
  let merchant: string
  if (dt) {
    merchant = cleanMerchant(text.slice(dt.index + dt.length))
  } else {
    // 날짜가 없으면 금액·할부 표시 뒤의 글자를 가맹점으로 본다
    const after = /(일시불|\d{1,2}\s*개월|[\d,]+\s*원)(?!.*(일시불|\d{1,2}\s*개월|[\d,]+\s*원))/s.exec(withoutTotals)
    merchant = after ? cleanMerchant(withoutTotals.slice(after.index + after[0].length)) : ''
  }

  return {
    kind,
    issuer,
    amount: krw ? amount : null,
    currency,
    originalAmount,
    merchant,
    approvedAt: dt?.iso ?? n.postedAt,
    last4,
    installmentMonths,
    approvalNo,
  }
}
