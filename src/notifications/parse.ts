export type Issuer = 'samsung' | 'lotte' | 'kb' | 'nh' | 'shinhan' | 'hyundai' | 'woori' | 'hana' | 'bc'

export const ISSUER_NAMES: Record<Issuer, string> = {
  samsung: '삼성카드', lotte: '롯데카드', kb: '국민카드', nh: '농협카드',
  shinhan: '신한카드', hyundai: '현대카드', woori: '우리카드', hana: '하나카드', bc: 'BC카드',
}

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
  ['nh', /NH\s*(농협)?\s*(BC)?\s*카드|농협\s*(BC)?\s*카드|NH\s*pay/i],
  ['shinhan', /신한\s*카드/],
  ['hyundai', /현대\s*카드/],
  ['woori', /우리\s*카드/],
  ['hana', /하나\s*카드/],
  // BC 브랜드를 다는 은행 카드(NH농협BC 등)가 있어 맨 마지막에 본다
  ['bc', /BC\s*카드|비씨\s*카드/i],
]

/** 카드사 앱 패키지 → 카드사 (알림 문구에 카드사 이름이 없어도 판별) */
export const CARD_APP_PACKAGES: Record<string, Issuer> = {
  'kr.co.samsungcard.mpocket': 'samsung',
  'com.lcacApp': 'lotte',
  'com.lotte.lottesmartpay': 'lotte',
  'com.kbcard.cxh.appcard': 'kb',
  'com.kbcard.kbkookmincard': 'kb',
  'nh.smart.card': 'nh',
  'nh.smart.nhallonepay': 'nh',
  'com.nh.cashcardapp': 'nh',
  // 아래 패키지 이름은 실제 기기에서 아직 확인 전 (문구에 카드사 이름이 있으면 그걸로도 판별)
  'com.shcard.smartpay': 'shinhan',
  'com.shinhancard.smartshinhan': 'shinhan',
  'com.hyundaicard.appcard': 'hyundai',
  'com.wooricard.smartapp': 'woori',
  'com.wooricard.wpay': 'woori',
  'com.hanaskcard.paycla': 'hana',
  'com.hanaskcard.rocomo.potal': 'hana',
  'com.bccard.bcpaybooc': 'bc',
  'kvp.jjy.MispAndroid320': 'bc',
}

const KST_MS = 9 * 3600 * 1000

// 결제가 아닌 카드 알림 (거절, 결제예정·청구 안내, 인사 등)
// 결제 알림 표시: '승인'·'취소', 또는 삼성카드 알림톡의 "전자상거래이용"·"일반이용"처럼 '…이용'으로 끝나는 낱말
// ("이용대금", "이용내역", "이용해" 같은 말은 해당하지 않는다)
const PAYMENT_WORD = /승인|취소|[가-힣]+이용(?![가-힣])/
const NOT_PAYMENT = /거절|실패|예정|결제일|명세|청구|감사합니다/
/** 결제 알림 끝에 붙는 포인트 안내 (예: "NH포인트 83점 적립 예정"). '예정'이 결제 예정 안내로 오해되지 않게 먼저 뺀다 */
const POINT_NOTE = /[A-Za-z가-힣]*포인트\s*[\d,]+\s*(점|P|원)?\s*(적립|사용|차감)?\s*(예정)?/gi
// 금액처럼 보이지만 결제 금액이 아닌 줄 (누적, 한도, 잔액)
const TOTALS = /(총\s*)?누적[^\d\n]*[\d,]+\s*원|(잔여|사용\s*가능|가용)?\s*한도[^\d\n]*[\d,]+\s*원|잔(여|액)[^\d\n]*[\d,]+\s*원/g
const FOREIGN = /(USD|US\$|EUR|JPY|CNY|GBP|\$)\s*([\d,]+(?:\.\d+)?)/i
// 가맹점 후보에서 지울 표시들
const NOISE = /\(\s*[\d,]+\s*원\s*\)|[\d,]+\s*원|(USD|US\$|EUR|JPY|CNY|GBP|\$)\s*[\d,]+(\.\d+)?|일시불|\d{1,2}\s*개월|\d{1,2}\/\d{1,2}\s+\d{1,2}:\d{2}/gi

export function detectIssuer(text: string): Issuer | null {
  for (const [issuer, re] of ISSUER_PATTERNS) if (re.test(text)) return issuer
  return null
}

/** "12/15 14:30" → 받은 시각과 가장 가까운 해로 연도를 정한다 */
export function parseDateTime(text: string, postedAt: string): { iso: string; index: number; length: number } | null {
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

/** 카드사 앱 알림 제목이 가맹점일 때 (예: 롯데카드 LOCA 앱 "땅스부대찌개 외도점"). 카드사·안내 제목이면 '' */
function merchantFromTitle(title: string): string {
  const t = title.replace(/\s+/g, ' ').trim()
  if (!t || detectIssuer(t) || /카드|card|승인|취소|결제|알림|pay|페이|안내|광고/i.test(t)) return ''
  return t
}

/** 본문에서 첫 금액 바로 앞 줄 (예: "가맹점\n100,000원 승인") */
function merchantBeforeAmount(text: string): string {
  const at = text.search(/[\d,]+\s*원/)
  if (at <= 0) return ''
  const lines = text.slice(0, at).split('\n').map((l) => l.trim()).filter(Boolean)
  const line = lines[lines.length - 1] ?? ''
  return detectIssuer(line) || /승인|취소|님$/.test(line) ? '' : line.replace(/\s+/g, ' ')
}

export function parseNotification(n: RawNotification): ParseResult {
  const text = n.body.replace(/\[Web발신\]/g, '').replace(POINT_NOTE, '').trim()
  const isKakao = n.packageName === KAKAO_PACKAGE
  // 카카오톡은 보낸 사람(제목)이 카드사일 때만 카드 알림으로 본다
  const issuer = isKakao ? detectIssuer(n.title) : CARD_APP_PACKAGES[n.packageName] ?? detectIssuer(`${n.title}\n${text}`)

  if (!issuer) return { kind: 'ignored', reason: '카드사 알림이 아님' }
  // 카드사 앱은 제목에만 "카드이용"이라고 쓰기도 한다 (카톡은 제목이 보낸 사람이라 본문만 본다)
  const wordsIn = isKakao ? text : `${n.title}\n${text}`
  if (!PAYMENT_WORD.test(wordsIn) || NOT_PAYMENT.test(text)) return { kind: 'ignored', reason: '결제 알림이 아님' }

  const kind: ParsedPayment['kind'] = /취소/.test(text) ? 'cancel' : 'approval'
  const stripped = text.replace(TOTALS, '')

  const foreign = FOREIGN.exec(stripped)
  let amount: number | null = null
  let currency = 'KRW'
  let originalAmount: number | null = null
  if (foreign) {
    currency = foreign[1] === '$' || /US\$/i.test(foreign[1]) ? 'USD' : foreign[1].toUpperCase()
    originalAmount = Number(foreign[2].replace(/,/g, ''))
    // 외화 결제는 바로 옆 괄호 안의 원화만 결제 금액으로 본다
    // 원화가 같이 적혀 있으면 그 금액을 쓴다: 바로 옆 괄호 → 알림 어디든 (누적·한도·잔액은 위에서 지웠다)
    const near = /^\s*\(\s*([\d,]+)\s*원\s*\)/.exec(stripped.slice(foreign.index + foreign[0].length))
    // 소수점 뒤 숫자("12.99"의 99)나 다음 줄 "원화"의 '원'을 금액으로 잡지 않는다
    const anywhere = /(?<![\d.,])(\d{1,3}(?:,\d{3})+|\d+)[ \t]*원(?!화)/.exec(stripped)
    const krw = near?.[1] ?? anywhere?.[1]
    amount = krw ? Number(krw.replace(/,/g, '')) : null
  } else {
    const krw = /([\d,]+)\s*원/.exec(stripped)
    amount = krw ? Number(krw[1].replace(/,/g, '')) : null
    if (!amount || amount <= 0) return { kind: 'failed', issuer, reason: '금액을 찾지 못함' }
  }

  const inst = /(\d{1,2})\s*개월/.exec(text)
  const installmentMonths = inst ? Math.max(1, Number(inst[1])) : 1
  const last4 = /(?:^|[^\d,/:])(\d{4})\)?\s*(?:승인|취소)/.exec(text)?.[1] ?? null
  const approvalNo = /승인번호\s*:?\s*(\d{4,})/.exec(text)?.[1] ?? null

  const dt = parseDateTime(text, n.postedAt)
  let candidate: string
  if (dt) {
    candidate = stripped.slice(stripped.indexOf(text.slice(dt.index, dt.index + dt.length)) + dt.length)
  } else {
    // 날짜가 없으면 마지막 금액·할부 표시 뒤의 글자
    const marks = [...stripped.matchAll(/일시불|\d{1,2}\s*개월|[\d,]+\s*원/g)]
    const last = marks[marks.length - 1]
    candidate = last ? stripped.slice(last.index! + last[0].length) : ''
  }
  // 가맹점: 카드사 앱 제목 → 날짜 뒤 글자 → 금액 앞 줄 순으로 찾는다 (카톡 제목은 보낸 카드사라 쓰지 않음)
  // 글자 없이 기호·가린 카드번호만 남은 것(예: "· 2*0*")은 가맹점이 아니다
  const afterAmount = cleanMerchant(candidate.replace(NOISE, ' '))
  const merchant = (!isKakao && merchantFromTitle(n.title)) || (/[가-힣A-Za-z]/.test(afterAmount) ? afterAmount : '') || merchantBeforeAmount(stripped)

  return {
    kind, issuer, amount: amount && amount > 0 ? amount : null, currency, originalAmount,
    merchant, approvedAt: dt?.iso ?? n.postedAt, last4, installmentMonths, approvalNo,
  }
}
