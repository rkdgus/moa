// 은행 알림 문구는 실제 캡처 전 "가정 형식"이다. 실제 알림을 받으면 그대로 추가해 보완한다.
import { decideBank, parseBankNotification } from './bank'
import type { ExistingTx } from './decide'
import type { RawNotification } from './parse'

const raw = (p: Partial<RawNotification>): RawNotification => ({
  id: 'r1', packageName: 'com.kbstar.kbbank', title: '', body: '', postedAt: '2026-12-21T00:00:30Z', deviceUserId: 'u1', ...p,
})

test('not a bank notification → null (card path handles it)', () => {
  expect(parseBankNotification(raw({ packageName: 'com.lcacApp', body: '롯데카드 승인 10,000원' }))).toBeNull()
  expect(parseBankNotification(raw({ packageName: 'com.kakao.talk', title: '엄마', body: '50,000원 입금했어' }))).toBeNull()
  expect(parseBankNotification(raw({ packageName: 'com.kakao.talk', title: 'KB국민카드', body: 'KB국민카드1234승인 12,000원' }))).toBeNull()
})

test('KB-style deposit without 원, balance ignored', () => {
  const r = parseBankNotification(raw({ body: '[KB]12/21 09:00\n123456**789\n(주)모아상사\n입금\n3,200,000\n잔액5,432,100' }))
  expect(r).toMatchObject({ kind: 'deposit', bank: 'kb', amount: 3200000, counterparty: '(주)모아상사', occurredAt: '2026-12-21T00:00:00.000Z' })
})

test('Shinhan-style deposit on one line with spaces', () => {
  const r = parseBankNotification(raw({ packageName: 'com.shinhan.sbanking', body: '신한12/21 09:00\n110-***-123456\n입금     50,000\n잔액   1,050,000\n 홍길동' }))
  expect(r).toMatchObject({ kind: 'deposit', bank: 'shinhan', amount: 50000, counterparty: '홍길동' })
})

test('NH-style withdrawal with 원', () => {
  const r = parseBankNotification(raw({ packageName: 'nh.smart.banking', body: '농협 출금35,000원\n12/21 09:00 351-****-5678 관리비 잔액1,234,000원' }))
  expect(r).toMatchObject({ kind: 'withdrawal', bank: 'nh', amount: 35000, counterparty: '관리비' })
})

test('Toss chat-style messages', () => {
  expect(parseBankNotification(raw({ packageName: 'viva.republica.toss', title: '입금', body: '홍길동님이 30,000원을 보냈어요' })))
    .toMatchObject({ kind: 'deposit', bank: 'toss', amount: 30000, counterparty: '홍길동' })
  expect(parseBankNotification(raw({ packageName: 'viva.republica.toss', title: '입출금 알림', body: '김철수님에게 12,000원 출금' })))
    .toMatchObject({ kind: 'withdrawal', bank: 'toss', amount: 12000, counterparty: '김철수' })
})

test('bank 알림톡 on KakaoTalk is read by the bank name in the title', () => {
  expect(parseBankNotification(raw({ packageName: 'com.kakao.talk', title: 'KB국민은행', body: '[KB]12/21 09:00\n123456**789\n홍길동\n입금\n100,000\n잔액200,000' })))
    .toMatchObject({ kind: 'deposit', bank: 'kb', amount: 100000 })
})

test('card bill auto-debit is marked so it is not counted twice', () => {
  const r = parseBankNotification(raw({ packageName: 'nh.smart.banking', body: '농협 출금523,000원\n12/21 09:00 351-****-5678 롯데카드 잔액1,234,000원' }))
  expect(r).toMatchObject({ kind: 'withdrawal', amount: 523000, cardBill: true })
})

test('bank ads, login and balance-only notices are ignored', () => {
  expect(parseBankNotification(raw({ body: '이번 달 적금 금리 연 5% 혜택을 확인하세요' }))).toMatchObject({ kind: 'ignored' })
  expect(parseBankNotification(raw({ body: '로그인 되었습니다' }))).toMatchObject({ kind: 'ignored' })
  expect(parseBankNotification(raw({ title: '입출금 알림', body: '입출금 알림 서비스가 신청되었습니다' }))).toMatchObject({ kind: 'ignored' })
})

test('deposit/withdrawal with no readable amount fails so it lands in the check list', () => {
  expect(parseBankNotification(raw({ body: '입금 내역이 있습니다' }))).toMatchObject({ kind: 'failed', bank: 'kb' })
})

describe('decideBank', () => {
  const at = '2026-12-21T00:00:00.000Z'
  const later = (min: number) => new Date(Date.parse(at) + min * 60_000).toISOString()
  const ex = (p: Partial<ExistingTx>): ExistingTx => ({
    id: 'e1', cardIssuer: null, last4: null, amount: 30000, merchant: null, occurredAt: at, approvalNo: null, installmentPlanId: null, ...p,
  })
  const dep = { kind: 'deposit' as const, bank: 'kb' as const, amount: 30000, counterparty: '홍길동', occurredAt: at, cardBill: false }
  const wd = { ...dep, kind: 'withdrawal' as const }

  test('deposit becomes a confirmed income', () => {
    expect(decideBank(dep, [])).toEqual({ action: 'create', tx: expect.objectContaining({ type: 'income', status: 'confirmed', amount: 30000, merchant: '홍길동', occurredAt: at }) })
  })

  test('withdrawal goes to the check list', () => {
    expect(decideBank(wd, [])).toEqual({ action: 'create', tx: expect.objectContaining({ type: 'expense', status: 'pending', amount: 30000, merchant: '홍길동' }) })
  })

  test('card bill auto-debit is skipped (already counted as card payments)', () => {
    expect(decideBank({ ...wd, cardBill: true }, [])).toEqual({ action: 'ignore', reason: '카드값 자동이체' })
  })

  test('withdrawal matching a card payment a few minutes apart is the same money (check card)', () => {
    expect(decideBank(wd, [ex({ id: 'c1', cardIssuer: 'nh', occurredAt: later(2) })])).toEqual({ action: 'duplicate', txId: 'c1' })
    expect(decideBank(wd, [ex({ id: 'c1', cardIssuer: 'nh', occurredAt: later(20) })]).action).toBe('create')
  })

  test('the same bank notice arriving twice (app + 알림톡) is recorded once', () => {
    expect(decideBank(dep, [ex({ id: 'b1', bank: 'kb', type: 'income', occurredAt: later(1) })])).toEqual({ action: 'duplicate', txId: 'b1' })
    expect(decideBank(dep, [ex({ id: 'b1', bank: 'kb', type: 'expense', occurredAt: later(1) })]).action).toBe('create')
  })
})

test('loan repayment and other "coming up" notices are not money moving yet', () => {
  const b = (title: string, body: string) => parseBankNotification(raw({ packageName: 'com.kbstar.kbbank', title, body }))
  expect(b('KB국민은행', '[KB국민은행] 대출 원리금 납입 예정 안내\n12/31 원리금 523,400원이 출금될 예정입니다. 출금계좌 잔액을 확인해 주세요.')).toMatchObject({ kind: 'ignored' })
  expect(b('KB국민은행', '12/30 자동이체 출금예정 150,000원 (관리비)')).toMatchObject({ kind: 'ignored' })
  expect(b('KB국민은행', '대출이자 연체 안내 미납금액 32,000원')).toMatchObject({ kind: 'ignored' })
  // 실제로 빠져나간 원리금은 그대로 기록한다
  expect(b('KB국민은행', '[KB]12/31 09:00 123-***-456 출금 523,400 대출원리금 잔액1,000,000')).toMatchObject({ kind: 'withdrawal', amount: 523400 })
})

test('KakaoBank notices are not recorded at all (app or KakaoTalk)', () => {
  expect(parseBankNotification(raw({ packageName: 'com.kakaobank.channel', title: '카카오뱅크', body: '홍길동님이 50,000원을 보냈어요' }))).toMatchObject({ kind: 'ignored', reason: '카카오뱅크 제외' })
  expect(parseBankNotification(raw({ packageName: 'com.kakao.talk', title: '카카오뱅크', body: '출금 12,000원 체크카드 GS25' }))).toMatchObject({ kind: 'ignored', reason: '카카오뱅크 제외' })
})
