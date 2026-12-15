# moa 2단계: 카드 알림 자동 기록 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 카드 알림 원문을 받아 저장하고, 앱이 열릴 때 파싱해 '확인 필요' 내역(중복 합치기·취소·할부·해외결제 포함)으로 만든다. 카드 등록과 알림 문구 붙여넣기 시험 화면을 제공한다.

**Architecture:** 원문 저장은 RPC `ingest_notification`(3단계 안드로이드 앱과 붙여넣기 화면이 호출). 처리는 웹 앱의 순수 함수(파서 → 판정기)와 얇은 데이터 계층이 한다. 동시에 두 기기가 처리해도 한 번만 되도록 원문을 `status='new'→'processing'` 조건부 업데이트로 선점한다.

**Tech Stack:** 1단계와 동일.

**Spec:** `docs/superpowers/specs/2026-12-15-moa-household-ledger-design.md` (사용자 결정 A: 파싱은 앱이 열릴 때 웹 앱에서)

## Global Constraints

- 1단계 Global Constraints 전부 유효 (KST, 원 단위 정수, RLS, 명시적 GRANT — 새 표마다 `authenticated`에 grant, anon 없음).
- 새 마이그레이션은 `supabase/migrations/0005_notifications.sql` 하나. 사용자가 SQL Editor에서 실행한다.
- 지원 카드사: `samsung | lotte | kb | nh`.
- 중복 판정: 같은 카드사, (양쪽에 끝 4자리가 있으면 같아야 함), 같은 금액, 가맹점 유사, 승인 시각 차이 ≤ 3분 → 같은 결제. 승인번호가 양쪽에 있으면 승인번호만으로 판정.
- 할부: 매달 나눠서 기록. 총액 ÷ 개월(내림), 나머지는 첫 달. k번째 달은 승인일 + k개월(말일 보정, KST). 첫 회차만 `pending`, 나머지는 `confirmed`. 첫 회차 확정 시 고른 카테고리를 같은 할부의 모든 회차에 적용.
- 취소: 같은 카드사·금액·가맹점의 60일 내 승인 내역을 찾아 삭제(할부면 계획의 미래 회차 삭제 + `cancelled_at`). 못 찾으면 `type='income'`, 메모 "카드 취소 환불: 가맹점"인 `pending` 내역.
- 해외결제·파싱 실패: `amount=null`인 `pending` 내역(외화는 메모에 원래 통화·금액, 실패는 메모에 원문). 합계·통계는 `amount` 없는 내역을 건너뛴다.
- 작성자: 카드를 찾으면 카드 소유자, 아니면 알림을 받은 기기의 사용자.
- 카테고리 자동 추천: 사용자가 가맹점 있는 내역을 확정하면 `merchant_rules(가맹점 정규화 → 카테고리)`를 저장하고, 이후 같은 가맹점에 적용.

## Review Focus

1. **두 기기가 동시에 앱을 열 때** — 같은 원문이 두 번 처리되면 안 된다. → Task 1 RPC/선점 테스트.
2. **같은 결제가 카드사 앱 + 카톡으로 둘 다 올 때** — 한 건만 남는다. → Task 3 테스트.
3. **연도 없는 날짜 "01/02 09:10"을 12월 31일에 받을 때** — 연도 추론이 다음 해로 가야 한다(받은 시각 기준 가장 가까운 날짜). → Task 2 테스트.
4. **금액 없는(null) 내역**이 홈·예산·통계 합계에서 오류 없이 빠진다. → Task 5 테스트.
5. **카드사 아닌 카톡 알림**은 내역을 만들지 않고 `ignored`. → Task 2/4 테스트.

---

### Task 1: DB — 카드, 알림 원문, 할부, 가맹점 규칙

**Files:** Create `supabase/migrations/0005_notifications.sql`; Test `tests/db/notifications.test.ts`

**Interfaces (Produces):**
- `cards(id, household_id, owner_id → auth.users, issuer check in (samsung,lotte,kb,nh), last4 text null check ~ '^\d{4}$', nickname text, created_at)`
- `raw_notifications(id, household_id, device_user_id uuid default auth.uid(), package_name, title, body, posted_at, received_at default now(), content_hash, status check in (new,processing,parsed,ignored,failed) default 'new', parse_error, transaction_id → transactions on delete set null, claimed_at)`, unique(household_id, content_hash)
- `installment_plans(id, household_id, card_id, merchant, total_amount bigint >0, months int >1, approved_at timestamptz, cancelled_at)`
- `merchant_rules(household_id, merchant_key text, category_id → categories on delete cascade, primary key(household_id, merchant_key))`
- `transactions` 추가 컬럼: `card_id → cards on delete set null`, `raw_notification_id uuid unique → raw_notifications on delete set null`, `approval_no text`, `installment_plan_id → installment_plans on delete cascade`, `installment_seq int`, `original_currency text`, `original_amount numeric`. `amount`는 null 허용, check `(amount > 0) or (amount is null and status = 'pending')`.
- RPC `ingest_notification(p_household_id uuid, p_package text, p_title text, p_body text, p_posted_at timestamptz) returns uuid` — 멤버만. hash = md5(package|title|body|minute(posted_at)). 이미 있으면 기존 id 반환.
- RPC `claim_notifications(p_household_id uuid, p_limit int default 20) returns setof raw_notifications` — `new` 또는 5분 넘게 `processing`인 행을 `processing`으로 바꾸고 반환(`for update skip locked`).
- RLS: 모든 새 표 멤버만. GRANT: cards·merchant_rules·installment_plans 전체, raw_notifications select/update.

- [ ] Step 1: 테스트 — `ingest dedups identical notification`, `non-member cannot ingest`, `claim returns each row once across two users`, `stale processing is reclaimed`, `amount null only allowed for pending`, `deleting card keeps transactions`.
- [ ] Step 2: 실패 확인 → Step 3: 구현 → Step 4: 통과 → Step 5: Commit

### Task 2: 알림 파서

**Files:** Create `src/notifications/parse.ts`, `src/notifications/merchant.ts`; Test `src/notifications/parse.test.ts`, `merchant.test.ts`

**Interfaces (Produces):**
```ts
type Issuer = 'samsung' | 'lotte' | 'kb' | 'nh'
interface RawNotification { id: string; packageName: string; title: string; body: string; postedAt: string; deviceUserId: string | null }
type ParseResult =
  | { kind: 'ignored'; reason: string }
  | { kind: 'failed'; issuer: Issuer; reason: string }
  | { kind: 'approval' | 'cancel'; issuer: Issuer; amount: number | null; currency: string; originalAmount: number | null;
      merchant: string; approvedAt: string; last4: string | null; installmentMonths: number; approvalNo: string | null }
parseNotification(n: RawNotification): ParseResult
normalizeMerchant(s: string): string   // 공백·(주)·주식회사·특수문자 제거, 소문자
sameMerchant(a: string, b: string): boolean  // 정규화 후 같거나 한쪽이 다른 쪽을 포함(3자 이상)
```
- 카드사 판별: 패키지명 표(삼성카드·롯데카드·KB Pay/국민카드·NH pay/농협카드 앱) 또는 제목/본문 키워드(삼성/롯데/KB국민·국민/NH·농협). 카카오톡(`com.kakao.talk`)은 키워드 + "승인|취소|결제"가 있어야 함.
- 금액 `([\d,]+)원`, 외화 `(USD|US\$|\$|EUR|JPY|CNY)\s?([\d,.]+)`, 할부 `(\d+)개월` / 일시불=1, 날짜 `(\d{1,2})/(\d{1,2})\s+(\d{1,2}):(\d{2})`(연도는 posted_at과 가장 가까운 해), 가맹점 = 날짜·시각 뒤 ~ "누적|잔여|$" 앞, 끝 4자리 `\*?(\d{4})\)?\s*승인` 등.
- 테스트용 샘플은 널리 쓰이는 문자 형식 기반 가정 문구(파일 상단 주석에 "가정 형식" 표시). 실제 캡처를 받으면 보완.

- [ ] Step 1: 테스트 — 카드사별 승인 1건씩(samsung/lotte/kb/nh), 카톡 알림톡 승인, 취소, 할부 3개월, 해외 USD, 연말 연도 추론, 카드사 아닌 카톡 → ignored, 금액 없는 카드 알림 → failed, `normalizeMerchant('(주)스타벅스 코리아')==='스타벅스코리아'`.
- [ ] Step 2~5: 실패 확인 → 구현 → 통과 → Commit

### Task 3: 판정기(중복·취소·할부 일정)

**Files:** Create `src/notifications/decide.ts`; Test `src/notifications/decide.test.ts`

**Interfaces (Produces):**
```ts
interface ExistingTx { id: string; cardIssuer: Issuer | null; last4: string | null; amount: number | null; merchant: string | null;
  occurredAt: string; approvalNo: string | null; source: TxSource; installmentPlanId: string | null }
type Decision =
  | { action: 'duplicate'; txId: string }
  | { action: 'create'; tx: NewNotificationTx }
  | { action: 'createInstallment'; plan: { totalAmount: number; months: number; approvedAt: string; merchant: string }; rows: NewNotificationTx[] }
  | { action: 'cancel'; txIds: string[]; planId: string | null }
  | { action: 'createRefund'; tx: NewNotificationTx }
  | { action: 'unparsed'; tx: NewNotificationTx }
interface NewNotificationTx { occurredAt: string; amount: number | null; type: TxType; merchant: string | null; memo: string | null;
  status: TxStatus; installmentSeq: number | null; approvalNo: string | null; originalCurrency: string | null; originalAmount: number | null }
decide(parsed: ParseResult, raw: RawNotification, recent: ExistingTx[], now: string): Decision | { action: 'ignore' }
installmentSchedule(totalAmount: number, months: number, approvedAt: string): Array<{ seq: number; amount: number; occurredAt: string }>
```
- `recent`는 최근 60일 같은 장부의 notification/excel 내역.

- [ ] Step 1: 테스트 — 같은 결제 3분 내 다른 채널 → duplicate, 4분 차이 → create, last4 다르면 create, 승인번호 같으면 시간 무관 duplicate, 취소 → 원 승인 id, 할부 취소 → planId, 원 승인 없는 취소 → createRefund, `installmentSchedule(100000, 3, '2026-01-31T03:00:00Z')` → 금액 [33334,33333,33333], 날짜 1/31·2/28·3/31(KST), 외화 → amount null + memo "USD 12.99".
- [ ] Step 2~5

### Task 4: 처리기 + 자동 실행

**Files:** Create `src/data/notifications.ts`, `src/data/cards.ts`, `src/app/useNotificationProcessor.ts`; Modify `src/App.tsx`(레이아웃에서 훅 실행); Test `src/data/notifications.test.ts`

**Interfaces (Produces):**
- `processNotifications(householdId: string, deps?: ProcessorDeps): Promise<{ processed: number }>` — `claim_notifications` → 각 원문 parse/decide → 쓰기 → 원문 status·transaction_id·parse_error 갱신. 카드 매칭(issuer+last4, 없으면 해당 카드사 카드가 1장일 때 그 카드), 작성자, merchant_rules 카테고리 적용.
- `ProcessorDeps`는 Supabase 호출을 묶은 인터페이스(테스트에서 메모리 구현으로 대체).
- `ingestNotification(householdId, packageName, title, body, postedAt): Promise<string>`
- `useNotificationProcessor()` — 마운트·창 포커스 시 실행(동시 실행 방지), 처리 수 > 0이면 `['tx']` 무효화.
- `cards.ts`: `useCards()`, `createCard(...)`, `deleteCard(id)`.

- [ ] Step 1: 테스트(메모리 deps) — 승인 → pending tx 생성 + raw parsed, 같은 결제 두 채널 → tx 1건 + raw 2건 모두 parsed(같은 transaction_id), 카톡 일반 대화 → ignored·tx 없음, merchant_rules 카테고리 적용, 카드 소유자가 작성자, 할부 3개월 → tx 3건(첫 회차만 pending).
- [ ] Step 2~5

### Task 5: 화면 — 카드 관리, 알림 시험, 확인 처리, null 금액

**Files:** Create `src/features/settings/CardManager.tsx`, `src/features/settings/NotificationLab.tsx`; Modify `SettingsPage.tsx`, `AddTransactionSheet.tsx`(확정 시 merchant_rules 저장·할부 카테고리 전파·원문 메모 표시·null 금액), `TransactionRow.tsx`(금액 없음 "금액 입력 필요"), `src/lib/stats.ts`·`budget.ts`·`HomePage.tsx`(null 금액 건너뜀), `src/data/transactions.ts`(`confirmTransaction`); Tests 각 컴포넌트·lib 테스트 추가

- 설정 > 카드: 카드사 선택, 끝 4자리(선택), 별칭, 소유자(가족 중) → 추가/삭제.
- 설정 > 알림 시험: 앱(카드사 앱/카카오톡) 선택 + 제목 + 본문 붙여넣기 → `ingestNotification` → `processNotifications` → 결과(만든 내역/무시/실패 사유) 표시. 최근 받은 원문 20개와 상태 목록.
- `confirmTransaction(tx, { categoryId, amount, memo })`: status confirmed, merchant 있으면 merchant_rules upsert, installment_plan_id 있으면 같은 계획 회차들 category 갱신.

- [ ] Step 1: 테스트 — `summarizeBudgets/monthlyTrend/categoryShare` null 금액 무시, 홈 합계 null 무시, 시트: 금액 없는 pending 내역은 금액 입력 후 저장 가능 + confirmTransaction 호출, 카드 추가 폼 호출 인자, 알림 시험 결과 문구.
- [ ] Step 2~5
