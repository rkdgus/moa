// 테스트 문구는 국내 카드사 결제 문자에서 널리 쓰이는 형식을 바탕으로 한 "가정 형식"이다.
// 실제 알림 캡처를 받으면 그대로 추가해 보완한다.
import { parseNotification, type RawNotification } from './parse'

const raw = (p: Partial<RawNotification>): RawNotification => ({
  id: 'r1', packageName: 'com.kbcard.cxh.appcard', title: '', body: '', postedAt: '2026-12-15T05:30:20Z', deviceUserId: 'u1', ...p,
})

test('KB approval', () => {
  const r = parseNotification(raw({ title: 'KB국민카드', body: 'KB국민카드1234승인\n홍*동님\n12,000원 일시불\n12/15 14:30\n스타벅스강남점\n누적1,234,567원' }))
  expect(r).toMatchObject({
    kind: 'approval', issuer: 'kb', amount: 12000, currency: 'KRW', merchant: '스타벅스강남점',
    approvedAt: '2026-12-15T05:30:00.000Z', last4: '1234', installmentMonths: 1,
  })
})

test('Samsung approval with merchant on the date line', () => {
  const r = parseNotification(raw({ packageName: 'kr.co.samsungcard.mpocket', body: '삼성카드(5678)승인 홍*동\n3,000원 일시불\n12/15 15:00 GS25역삼점\n누적 45,000원' }))
  expect(r).toMatchObject({ kind: 'approval', issuer: 'samsung', amount: 3000, merchant: 'GS25역삼점', last4: '5678' })
})

test('Lotte approval with masked card number', () => {
  const r = parseNotification(raw({ packageName: 'com.lcacApp', body: '롯데카드(9*1*)승인\n홍*동\n45,000원 일시불\n12/15 18:20\n이마트' }))
  expect(r).toMatchObject({ kind: 'approval', issuer: 'lotte', amount: 45000, merchant: '이마트', last4: null })
})

test('NH approval', () => {
  const r = parseNotification(raw({ packageName: 'nh.smart.card', body: 'NH카드3*4*승인\n홍*동\n8,500원 일시불\n12/15 12:05\n김밥천국\n총누적123,000원' }))
  expect(r).toMatchObject({ kind: 'approval', issuer: 'nh', amount: 8500, merchant: '김밥천국' })
})

test('KakaoTalk 알림톡 card approval', () => {
  const r = parseNotification(raw({ packageName: 'com.kakao.talk', title: 'KB국민카드', body: '[Web발신]\nKB국민카드 1234 승인\n홍*동님\n12,000원 일시불\n12/15 14:30\n스타벅스강남점' }))
  expect(r).toMatchObject({ kind: 'approval', issuer: 'kb', amount: 12000, merchant: '스타벅스강남점', last4: '1234' })
})

test('cancel', () => {
  const r = parseNotification(raw({ body: 'KB국민카드1234취소\n홍*동님\n12,000원 일시불\n12/15 14:40\n스타벅스강남점' }))
  expect(r).toMatchObject({ kind: 'cancel', issuer: 'kb', amount: 12000, merchant: '스타벅스강남점' })
})

test('installment months', () => {
  const r = parseNotification(raw({ body: '삼성카드(5678)승인 홍*동\n1,200,000원 03개월\n12/15 16:00 하이마트' }))
  expect(r).toMatchObject({ kind: 'approval', amount: 1200000, installmentMonths: 3, merchant: '하이마트' })
})

test('foreign currency keeps original and no KRW amount', () => {
  const r = parseNotification(raw({ body: 'KB국민카드1234승인\n홍*동님\nUSD 12.99\n12/15 09:00\nNETFLIX.COM' }))
  expect(r).toMatchObject({ kind: 'approval', amount: null, currency: 'USD', originalAmount: 12.99, merchant: 'NETFLIX.COM' })
})

test('approval number is captured', () => {
  const r = parseNotification(raw({ body: 'KB국민카드1234승인 12,000원 일시불 12/15 14:30 스타벅스 승인번호 30012345' }))
  expect(r).toMatchObject({ approvalNo: '30012345', merchant: '스타벅스' })
})

test('year inferred nearest to received time', () => {
  const newYear = parseNotification(raw({ postedAt: '2026-12-31T15:30:00Z', body: 'KB국민카드1234승인 5,000원 일시불 01/01 00:29 편의점' }))
  expect(newYear).toMatchObject({ approvedAt: '2026-12-31T15:29:00.000Z' })
  const lastYear = parseNotification(raw({ postedAt: '2027-01-01T00:10:00Z', body: 'KB국민카드1234승인 5,000원 일시불 12/31 23:59 편의점' }))
  expect(lastYear).toMatchObject({ approvedAt: '2026-12-31T14:59:00.000Z' })
})

test('no date in text falls back to posted time', () => {
  const r = parseNotification(raw({ body: '삼성카드 승인 7,000원 일시불 다이소' }))
  expect(r).toMatchObject({ kind: 'approval', amount: 7000, approvedAt: '2026-12-15T05:30:20Z', merchant: '다이소' })
})

test('ordinary KakaoTalk message is ignored', () => {
  expect(parseNotification(raw({ packageName: 'com.kakao.talk', title: '엄마', body: '저녁 뭐 먹어?' }))).toMatchObject({ kind: 'ignored' })
  expect(parseNotification(raw({ packageName: 'com.kakao.talk', title: '친구', body: '삼성카드 혜택 좋더라' }))).toMatchObject({ kind: 'ignored' })
})

test('card app marketing push is ignored', () => {
  expect(parseNotification(raw({ body: 'KB국민카드 12월 이벤트! 최대 50% 할인' }))).toMatchObject({ kind: 'ignored' })
})

test('payment notification without amount fails', () => {
  expect(parseNotification(raw({ packageName: 'kr.co.samsungcard.mpocket', body: '삼성카드 승인 안내. 자세한 내용은 앱에서 확인하세요' }))).toMatchObject({ kind: 'failed', issuer: 'samsung' })
})

// --- 검토 지적 재현 ---
test('declined / statement / thank-you messages are not payments', () => {
  for (const body of [
    '[KB국민카드] 승인거절 잔액부족 12/15 14:30 12,000원 스타벅스',
    '[삼성카드] 12월 결제예정금액은 523,000원 입니다. 결제일 12/25',
    '[롯데카드] 결제 감사합니다 5,000원',
  ]) expect(parseNotification(raw({ body })).kind, body).toBe('ignored')
})

test('KakaoTalk needs the card company as sender title', () => {
  expect(parseNotification(raw({ packageName: 'com.kakao.talk', title: '친구', body: '삼성카드로 결제 승인 30,000원 됐어' })).kind).toBe('ignored')
})

test('foreign amount ignores running totals and limits', () => {
  expect(parseNotification(raw({ body: 'KB국민카드1234승인 USD 12.50 12/15 09:00 AMAZON 누적:345,000원' }))).toMatchObject({ amount: null, currency: 'USD', originalAmount: 12.5 })
  expect(parseNotification(raw({ body: 'KB국민카드1234승인 USD 12.99 12/15 09:00 NETFLIX 잔여한도 1,000,000원' }))).toMatchObject({ amount: null, originalAmount: 12.99 })
  expect(parseNotification(raw({ body: 'KB국민카드1234승인 USD 10.00(13,500원) 12/15 09:00 APPLE' }))).toMatchObject({ amount: 13500, currency: 'USD', originalAmount: 10 })
})

test('merchant excludes amount and installment when date comes first', () => {
  expect(parseNotification(raw({ packageName: 'com.lcacApp', body: '롯데카드 승인 12/15 14:30 12,000원 일시불 스타벅스' }))).toMatchObject({ merchant: '스타벅스', amount: 12000 })
})

test('issuer detected from card app package name', () => {
  expect(parseNotification(raw({ packageName: 'com.kbcard.cxh.appcard', title: 'KB Pay', body: '승인 12,000원 일시불 12/15 14:30 스타벅스' }))).toMatchObject({ kind: 'approval', issuer: 'kb' })
})

test.each([
  ['신한카드', 'shinhan'], ['현대카드', 'hyundai'], ['우리카드', 'woori'], ['하나카드', 'hana'], ['BC카드', 'bc'], ['비씨카드', 'bc'],
])('KakaoTalk %s approval is recognized', (name, issuer) => {
  const r = parseNotification(raw({ packageName: 'com.kakao.talk', title: name, body: `[Web발신]\n${name}(9876)승인 홍*동\n8,500원 일시불\n12/15 14:30 김밥천국` }))
  expect(r).toMatchObject({ kind: 'approval', issuer, amount: 8500, merchant: '김밥천국', last4: '9876' })
})

test.each([
  ['com.shcard.smartpay', 'shinhan'], ['com.hyundaicard.appcard', 'hyundai'], ['com.wooricard.smartapp', 'woori'],
  ['com.hanaskcard.paycla', 'hana'], ['com.bccard.bcpaybooc', 'bc'],
])('card app package %s maps to %s without issuer name in text', (packageName, issuer) => {
  const r = parseNotification(raw({ packageName, title: '결제 알림', body: '승인 8,500원 일시불\n12/15 14:30 김밥천국' }))
  expect(r).toMatchObject({ kind: 'approval', issuer, amount: 8500 })
})

test('NH BC-branded card stays NH', () => {
  expect(parseNotification(raw({ packageName: 'com.kakao.talk', title: 'NH농협카드', body: 'NH농협BC카드(1111)승인 5,000원 일시불 12/15 14:30 GS25' }))).toMatchObject({ issuer: 'nh' })
})

// 실제 알림 (롯데카드 LOCA 앱): 제목이 가맹점인 경우
test('Lotte LOCA app: merchant is the notification title', () => {
  const r = parseNotification(raw({ packageName: 'com.lcacApp', title: '땅스부대찌개 외도점', body: '11,900원 승인\nMobile x LOCA SE(4*5*)\n일시불, 12/16 12:16\n누적금액 506,850원' }))
  expect(r).toMatchObject({ kind: 'approval', issuer: 'lotte', amount: 11900, merchant: '땅스부대찌개 외도점' })
})

// 실제 알림 (롯데카드 LOCA 앱): 제목이 카드사 이름이면 금액 앞 줄이 가맹점
test('Lotte LOCA app: card-name title falls back to the line before the amount', () => {
  const r = parseNotification(raw({ packageName: 'com.lcacApp', title: '롯데카드', body: '주식회사 트레일월드 (Trail World Co., Lt\n100,000원 승인\nMobile x LOCA SE(4*5*)\n일시불, 12/14 12:14\n누적금액 882,806원' }))
  expect(r).toMatchObject({ kind: 'approval', issuer: 'lotte', amount: 100000, merchant: '주식회사 트레일월드 (Trail World Co., Lt' })
})

test('KakaoTalk title (card company) is never used as the merchant', () => {
  const r = parseNotification(raw({ packageName: 'com.kakao.talk', title: 'KB국민카드', body: 'KB국민카드1234승인\n12,000원 일시불\n12/15 14:30\n스타벅스강남점' }))
  expect(r).toMatchObject({ merchant: '스타벅스강남점' })
})

// 실제 캡처: 삼성카드 카톡 알림톡은 '승인' 대신 "전자상거래이용"처럼 '…이용'으로 온다
test('Samsung Kakao alimtalk with "…이용" instead of 승인', () => {
  const k = (body: string, postedAt: string) => parseNotification(raw({ packageName: 'com.kakao.talk', title: '삼성카드', body, postedAt }))
  expect(k('삼성카드 유*영님 전자상거래이용\n12/18 18:25 11번가 13,900원', '2026-12-18T09:25:10Z')).toMatchObject({
    kind: 'approval', issuer: 'samsung', amount: 13900, merchant: '11번가', approvedAt: '2026-12-18T09:25:00.000Z', last4: null,
  })
  expect(k('삼성카드 유*영님 전자상거래이용\n12/16 12:11 네이버파이낸\n19,600원', '2026-12-16T03:11:10Z')).toMatchObject({
    kind: 'approval', issuer: 'samsung', amount: 19600, merchant: '네이버파이낸',
  })
  expect(k('삼성카드 홍*동님 일반이용\n12/18 12:00 GS25 3,000원', '2026-12-18T03:00:10Z')).toMatchObject({ kind: 'approval', amount: 3000, merchant: 'GS25' })
})

test('"이용" words that are not a payment stay ignored', () => {
  const k = (body: string) => parseNotification(raw({ packageName: 'com.kakao.talk', title: '삼성카드', body }))
  expect(k('삼성카드 이용대금 안내\n12월 이용금액 223,000원')).toMatchObject({ kind: 'ignored' })
  expect(k('삼성카드 이용내역조회 서비스를 이용해 보세요')).toMatchObject({ kind: 'ignored' })
})

test('NH card app: a point-earning line ("적립 예정") does not make a payment look like a notice', () => {
  const body = '강김밥집\n11,800원\n일시불 · 2*0*\nNH포인트 83점 적립 예정'
  // 앱 알림 제목이 "카드이용"이고 본문엔 승인이란 말이 없다
  expect(parseNotification(raw({ packageName: 'nh.smart.nhallonepay', title: '카드이용', body }))).toMatchObject({ kind: 'approval', issuer: 'nh', amount: 11800, merchant: '강김밥집' })
  expect(parseNotification(raw({ packageName: 'nh.smart.card', title: 'NH농협카드', body: 'NH카드2*0*승인 홍*동 11,800원 일시불 12/22 17:18 강김밥집 NH포인트 83점 적립예정' })))
    .toMatchObject({ kind: 'approval', amount: 11800 })
  // 진짜 예정·청구 안내는 여전히 버린다
  expect(parseNotification(raw({ packageName: 'nh.smart.card', title: 'NH농협카드', body: '12/25 결제예정금액 320,000원 이용해 주셔서 감사합니다' })).kind).toBe('ignored')
})

test('a foreign payment uses the KRW amount written anywhere in the notice', () => {
  const k = (body: string) => parseNotification(raw({ packageName: 'com.shcard.smartpay', body }))
  expect(k('신한카드(1234)해외승인 홍*동 18,839원 USD 12.99 12/15 09:00 NETFLIX')).toMatchObject({ amount: 18839, currency: 'USD', originalAmount: 12.99 })
  expect(k('신한카드(1234)승인 홍*동\nUSD 12.99\n원화 18,839원\n12/15 09:00 NETFLIX')).toMatchObject({ amount: 18839, currency: 'USD' })
  expect(k('신한카드(1234)승인 USD 12.99 (원화환산 18,839원) 12/15 09:00 NETFLIX')).toMatchObject({ amount: 18839 })
  // 누적·한도·잔액 금액은 결제 금액이 아니다
  expect(k('신한카드(1234)승인 USD 12.99 12/15 09:00 NETFLIX 누적 345,000원')).toMatchObject({ amount: null, originalAmount: 12.99 })
})
