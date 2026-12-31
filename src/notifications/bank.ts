import { base, DUPLICATE_WINDOW_MS, type ExistingTx, type NewNotificationTx } from './decide'
import { KAKAO_PACKAGE, detectIssuer, parseDateTime, type RawNotification } from './parse'

/** 은행 입출금 알림 (카드 알림과 따로 읽는다) */
export type Bank = 'kb' | 'shinhan' | 'woori' | 'hana' | 'nh' | 'ibk' | 'kakaobank' | 'toss'

export const BANK_NAMES: Record<Bank, string> = {
  kb: 'KB국민은행', shinhan: '신한은행', woori: '우리은행', hana: '하나은행',
  nh: 'NH농협은행', ibk: 'IBK기업은행', kakaobank: '카카오뱅크', toss: '토스뱅크',
}

/** 은행 앱 패키지 → 은행. 실제 기기에서 아직 확인 전인 이름도 있다 (알림이 안 들어오면 여기부터 확인) */
export const BANK_APP_PACKAGES: Record<string, Bank> = {
  'com.kbstar.kbbank': 'kb',
  'com.shinhan.sbanking': 'shinhan',
  'com.wooribank.smart.npib': 'woori',
  'com.kebhana.hanapush': 'hana',
  'nh.smart.banking': 'nh',
  'com.nonghyup.nhallonebank': 'nh',
  'com.ibk.android.ionebank': 'ibk',
  'com.ibk.neobanking': 'ibk',
  'com.kakaobank.channel': 'kakaobank',
  'viva.republica.toss': 'toss',
}

// 카톡 알림톡 제목(보낸 채널)으로 은행을 알아본다
const BANK_TITLES: Array<[Bank, RegExp]> = [
  ['kb', /국민\s*은행|KB\s*(국민)?\s*은행|KB\s*스타\s*뱅킹/i],
  ['shinhan', /신한\s*은행|SOL\s*뱅크/i],
  ['woori', /우리\s*은행|WON\s*뱅킹/i],
  ['hana', /하나\s*은행|하나\s*원큐/],
  ['nh', /농협\s*은행|NH\s*(농협)?\s*은행|NH\s*스마트\s*뱅킹|올원\s*뱅크/i],
  ['ibk', /기업\s*은행|IBK/i],
  ['kakaobank', /카카오\s*뱅크/],
  ['toss', /토스/],
]

export type BankParse =
  | { kind: 'deposit' | 'withdrawal'; bank: Bank; amount: number; counterparty: string; occurredAt: string; cardBill: boolean }
  | { kind: 'ignored'; bank: Bank; reason: string }
  | { kind: 'failed'; bank: Bank; reason: string }

const DEPOSIT = /입금|받았|들어왔/
const WITHDRAWAL = /출금|보냈|지급|이체|빠져나/
const BALANCE = /(잔액|잔고|출금\s*가능\s*(금)?액?)\s*:?\s*[\d,]+\s*원?/g
// 상대 이름을 찾을 때 지울 것들
const BANK_WORDS = /\[[^\]]*\]|KB\s*국민\s*은행|국민\s*은행|신한\s*은행|우리\s*은행|하나\s*은행|NH\s*농협\s*은행|농협\s*은행|IBK\s*기업\s*은행|기업\s*은행|카카오\s*뱅크|토스\s*뱅크|토스|^\s*(KB|신한|우리|하나|농협|NH|IBK)/gim
const FLOW_WORDS = /자동\s*이체|입금|출금|이체|지급|입출금\s*알림/g
const NUMBERS = /\d{1,2}\/\d{1,2}(\s+\d{1,2}:\d{2})?|\d{1,2}:\d{2}|[\d*]+(-[\d*]+)+|\d*\*+\d*|[\d,]+\s*원|\d{1,3}(,\d{3})+/g
// 카드값 자동이체: 카드 결제로 이미 잡힌 돈이라 따로 표시한다
const CARD_BILL = /카드/
/** 아직 돈이 움직이지 않은 안내 (대출 원리금 납입 예정, 자동이체 출금 예정, 연체·미납 안내 등) */
const NOT_YET = /예정|예약|연체|미납|잔액\s*부족|납부\s*기한|납입\s*일/

function bankOf(n: RawNotification): Bank | null {
  const byApp = BANK_APP_PACKAGES[n.packageName]
  if (byApp) return byApp
  if (n.packageName !== KAKAO_PACKAGE) return null
  const bank = BANK_TITLES.find(([, re]) => re.test(n.title))?.[0] ?? null
  // "KB국민카드"처럼 카드사 채널은 카드 알림으로 (은행 이름이 분명할 때만 은행으로 본다)
  if (!bank || (detectIssuer(n.title) && !/은행|뱅크|뱅킹|원큐|토스/.test(n.title))) return null
  return bank
}

function kindOf(text: string): 'deposit' | 'withdrawal' | null {
  // "홍길동님이 3만원을 보냈어요"는 나에게 들어온 돈
  if (/님이\s[\s\S]*(보냈|보내)/.test(text)) return 'deposit'
  const d = text.search(DEPOSIT)
  const w = text.search(WITHDRAWAL)
  if (d < 0 && w < 0) return null
  if (w < 0) return 'deposit'
  if (d < 0) return 'withdrawal'
  return d < w ? 'deposit' : 'withdrawal'
}

function amountOf(text: string): number | null {
  const won = /(\d{1,3}(?:,\d{3})+|\d+)\s*원/.exec(text)
  const comma = /(?<![\d\-*/:.,])(\d{1,3}(?:,\d{3})+)(?![\d\-*])/.exec(text)
  const bare = /(?:입금|출금)\s*(\d+)(?![\d\-*/:,])/.exec(text)
  const m = won ?? comma ?? bare
  const v = m ? Number(m[1].replace(/,/g, '')) : 0
  return v > 0 ? v : null
}

function counterpartyOf(text: string): string {
  const chat = /([^\s\n]+?)님(?:이|에게|으로부터|께|한테)/.exec(text)
  if (chat) return chat[1]
  const left = text.replace(BANK_WORDS, ' ').replace(FLOW_WORDS, ' ').replace(NUMBERS, ' ')
  const seg = left.split(/\n|\s{2,}/).map((s) => s.trim()).find((s) => /[가-힣A-Za-z]/.test(s)) ?? ''
  return seg.slice(0, 30)
}

/** 은행 입출금 알림이면 해석 결과, 은행 알림이 아니면 null (카드 알림으로 넘어간다) */
export function parseBankNotification(n: RawNotification): BankParse | null {
  const bank = bankOf(n)
  if (!bank) return null
  // 카카오뱅크는 앱·카톡 알림 모두 기록하지 않는다 (사용자 요청)
  if (bank === 'kakaobank') return { kind: 'ignored', bank, reason: '카카오뱅크 제외' }
  const text = `${n.title}\n${n.body}`.replace(/\[Web발신\]/g, '').replace(/입출금/g, '')
  if (NOT_YET.test(text)) return { kind: 'ignored', bank, reason: '예정·안내 알림' }
  const kind = kindOf(text)
  if (!kind) return { kind: 'ignored', bank, reason: '입출금 알림이 아님' }
  const stripped = text.replace(BALANCE, ' ')
  const amount = amountOf(stripped)
  if (!amount) return { kind: 'failed', bank, reason: '금액을 찾지 못함' }
  // 상대 이름은 본문에서 찾는다 (제목은 보통 "KB스타뱅킹" 같은 앱·은행 이름)
  const body = n.body.replace(/\[Web발신\]/g, '').replace(/입출금/g, '').replace(BALANCE, ' ')
  const titleIsBank = BANK_TITLES.some(([, re]) => re.test(n.title)) || /뱅킹|뱅크|은행|알림/.test(n.title)
  const counterparty = counterpartyOf(body) || (titleIsBank ? '' : counterpartyOf(n.title))
  return {
    kind, bank, amount, counterparty,
    occurredAt: parseDateTime(text, n.postedAt)?.iso ?? n.postedAt,
    cardBill: kind === 'withdrawal' && CARD_BILL.test(counterparty),
  }
}

/** 체크카드 결제는 카드 알림과 은행 출금 알림이 둘 다 온다: 이 시간 안의 같은 금액 카드 결제는 같은 돈으로 본다 */
export const CARD_MATCH_WINDOW_MS = 10 * 60 * 1000

export type BankDecision =
  | { action: 'ignore'; reason: string }
  | { action: 'duplicate'; txId: string }
  | { action: 'create'; tx: NewNotificationTx }

/** 입금은 바로 수입으로, 출금은 '확인할 결제'로 (카드값 자동이체·이미 잡힌 카드 결제는 빼고) */
export function decideBank(p: Extract<BankParse, { kind: 'deposit' | 'withdrawal' }>, recent: ExistingTx[]): BankDecision {
  const at = Date.parse(p.occurredAt)
  const near = (e: ExistingTx, ms: number) => e.amount === p.amount && Math.abs(Date.parse(e.occurredAt) - at) <= ms
  const type = p.kind === 'deposit' ? 'income' : 'expense'

  const same = recent.find((e) => e.bank === p.bank && e.type === type && near(e, DUPLICATE_WINDOW_MS))
  if (same) return { action: 'duplicate', txId: same.id }

  if (p.kind === 'withdrawal') {
    if (p.cardBill) return { action: 'ignore', reason: '카드값 자동이체' }
    const card = recent.find((e) => !!e.cardIssuer && !e.cancelled && near(e, CARD_MATCH_WINDOW_MS))
    if (card) return { action: 'duplicate', txId: card.id }
  }

  return {
    action: 'create',
    tx: base({
      occurredAt: p.occurredAt, amount: p.amount, type, merchant: p.counterparty || null,
      status: p.kind === 'deposit' ? 'confirmed' : 'pending',
    }),
  }
}
