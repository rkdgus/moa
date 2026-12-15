# moa 1단계: 핵심 웹 앱 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 가족이 함께 쓰는 가계부 웹 앱(PWA)의 핵심 — 로그인, 장부 공유·초대, 수입/지출 기록, 카테고리, 월별 예산, 통계 — 을 만들어 Cloudflare Pages에 배포한다.

**Architecture:** React SPA가 Supabase(Postgres + Auth)를 직접 호출한다. 데이터 접근 권한은 전부 Postgres RLS로 강제하고, 장부 생성·초대 수락처럼 여러 테이블을 건드리는 작업은 `security definer` RPC로 만든다. 계산 로직(금액·월 범위·예산·통계)은 순수 함수로 분리해 단위 테스트한다.

**Tech Stack:** Vite + React 18 + TypeScript, Tailwind CSS, React Router, TanStack Query, Supabase JS v2, Recharts, vite-plugin-pwa, Vitest + Testing Library, PGlite(RLS 테스트용).

**Spec:** `docs/superpowers/specs/2026-12-15-moa-household-ledger-design.md`

이 계획은 스펙의 1단계만 다룬다. 이후 계획: 2단계(카드·알림 수집·파서·중복·할부), 3단계(안드로이드 앱), 4단계(엑셀 가져오기). 1단계 스키마는 2단계가 쓸 `source`, `status`, `merchant` 컬럼을 미리 둔다.

## Global Constraints

- 금액은 **원 단위 정수**(`bigint`), 항상 양수. 수입/지출은 `type` 컬럼(`'income' | 'expense'`)으로 구분.
- 모든 날짜 계산의 기준 시간대는 **Asia/Seoul**. DB에는 `timestamptz`로 저장.
- 모든 테이블은 RLS 활성화. **해당 장부 멤버만** 읽고 쓴다. 장부 내 내역은 멤버 전원이 보고 수정할 수 있다.
- 예산 경고: 사용률 **≥ 80% 경고**, **> 100% 초과**.
- '확인 필요'(`status='pending'`) 내역도 합계·예산·통계에 포함한다.
- UI 문구는 한국어. 모바일 우선 레이아웃(최소 폭 360px).
- 비밀키(service role key)는 프론트엔드·저장소에 넣지 않는다. 프론트엔드는 `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`만 쓴다.

## Review Focus

1. **한국 시간 월 경계** — 12월 31일 23:30(KST)에 쓴 지출은 12월에 잡혀야 한다(UTC로는 같은 날 14:30이지만, 1일 00:30 KST는 UTC 전날). → Task 1 `monthRange` 테스트, Task 6 통계 테스트.
2. **장부 밖 사용자의 접근** — 다른 장부 사용자, 만료·사용된 초대 토큰으로는 아무것도 읽거나 합류할 수 없어야 한다. → Task 2 RLS 테스트.
3. **금액 입력** — "12,000", "12000원", 공백, 0, 음수, 소수, 빈 값. 양의 정수만 통과. → Task 1 `parseAmountInput` 테스트.
4. **쓰고 있는 카테고리 삭제** — 삭제가 실패하거나 내역이 사라지면 안 된다. 내역은 '미분류'로 남는다. → Task 2 테스트.
5. **예산 0원 / 예산 없는 카테고리** — 0으로 나누기 없이 표시되어야 한다. → Task 5 `budgetProgress` 테스트.

---

## File Structure

```
package.json, vite.config.ts, tsconfig.json, tailwind.config.ts, index.html, .env.example
supabase/migrations/
  0001_schema.sql        테이블·제약·인덱스
  0002_rls.sql           RLS 정책, is_member() 헬퍼
  0003_rpc.sql           create_household, create_invite, accept_invite, 기본 카테고리
tests/db/harness.ts      PGlite + Supabase auth 스텁 + 마이그레이션 실행
tests/db/*.test.ts
src/main.tsx, src/App.tsx            라우터, QueryClient, 인증 가드
src/lib/supabase.ts                  클라이언트 생성
src/lib/types.ts                     도메인 타입
src/lib/money.ts                     금액 포맷/파싱
src/lib/month.ts                     KST 월 범위
src/lib/budget.ts                    예산 진행률
src/lib/stats.ts                     통계 집계
src/data/household.ts                장부·멤버·초대 쿼리
src/data/transactions.ts             내역 CRUD
src/data/categories.ts               카테고리 CRUD
src/data/budgets.ts                  예산 CRUD
src/features/auth/LoginPage.tsx
src/features/household/{OnboardingPage,InvitePage}.tsx
src/features/home/HomePage.tsx
src/features/transactions/{AddTransactionSheet,TransactionListPage,AmountKeypad}.tsx
src/features/budgets/BudgetPage.tsx
src/features/stats/StatsPage.tsx
src/features/settings/{SettingsPage,CategoryManager}.tsx
src/components/{BottomNav,MonthPicker}.tsx
```

---

### Task 1: 프로젝트 골격 + 금액·월 유틸

**Files:**
- Create: 프로젝트 설정 파일 일체, `src/lib/money.ts`, `src/lib/month.ts`, `src/lib/types.ts`
- Test: `src/lib/money.test.ts`, `src/lib/month.test.ts`

**Interfaces:**
- Produces:
  - `formatKRW(amount: number): string` → `"12,000원"`
  - `parseAmountInput(input: string): number | null` — 양의 정수만, 아니면 `null`
  - `type YearMonth = string` (`"2026-12"`)
  - `monthRange(ym: YearMonth): { start: string; end: string }` — KST 월 시작/다음 달 시작을 ISO(UTC) 문자열로, `[start, end)`
  - `shiftMonth(ym: YearMonth, delta: number): YearMonth`
  - `currentYearMonth(now?: Date): YearMonth` — KST 기준
  - `toYearMonth(iso: string): YearMonth` — KST 기준
  - `types.ts`: `TxType = 'income'|'expense'`, `TxStatus = 'pending'|'confirmed'`, `TxSource = 'manual'|'notification'|'excel'`, `Transaction`, `Category`, `Budget`, `Member` (필드는 Task 2 스키마의 snake_case 컬럼과 동일)

- [ ] **Step 1: 골격 생성** — `npm create vite@latest . -- --template react-ts`, 의존성 설치(`@supabase/supabase-js @tanstack/react-query react-router-dom recharts`, dev: `tailwindcss @tailwindcss/vite vitest @testing-library/react @testing-library/jest-dom jsdom @electric-sql/pglite vite-plugin-pwa`). `npm test` = `vitest run`. `.env.example`에 두 변수. `.gitignore`에 `.env*`(단 `.env.example` 제외).
- [ ] **Step 2: 실패하는 테스트 작성**

```ts
// money.test.ts
expect(formatKRW(1234567)).toBe('1,234,567원')
expect(formatKRW(0)).toBe('0원')
expect(parseAmountInput('12,000')).toBe(12000)
expect(parseAmountInput(' 12000원 ')).toBe(12000)
for (const bad of ['', '0', '-500', '12.5', 'abc', '1e3']) expect(parseAmountInput(bad)).toBeNull()

// month.test.ts
expect(monthRange('2026-12')).toEqual({ start: '2026-11-30T15:00:00.000Z', end: '2026-12-31T15:00:00.000Z' })
expect(toYearMonth('2026-12-31T14:30:00Z')).toBe('2026-12')   // 23:30 KST
expect(toYearMonth('2026-12-31T15:30:00Z')).toBe('2027-01')   // 00:30 KST
expect(shiftMonth('2026-01', -1)).toBe('2025-12')
expect(shiftMonth('2026-12', 1)).toBe('2027-01')
expect(currentYearMonth(new Date('2026-12-31T15:30:00Z'))).toBe('2027-01')
```

- [ ] **Step 3: `npm test` → 실패 확인**
- [ ] **Step 4: 구현** — KST는 서머타임이 없으므로 +9시간 고정 오프셋으로 계산(라이브러리 불필요).
- [ ] **Step 5: `npm test` → 통과, `npm run build` 성공**
- [ ] **Step 6: Commit** `chore: scaffold app with money and month utils`

---

### Task 2: DB 스키마 + RLS + RPC

**Files:**
- Create: `supabase/migrations/0001_schema.sql`, `0002_rls.sql`, `0003_rpc.sql`, `tests/db/harness.ts`
- Test: `tests/db/rls.test.ts`, `tests/db/rpc.test.ts`

**Interfaces:**
- Produces (테이블, 모두 `id uuid pk default gen_random_uuid()`, `created_at timestamptz default now()`):
  - `households(name text not null, created_by uuid → auth.users)`
  - `household_members(household_id, user_id → auth.users, role text check in ('owner','member'), display_name text not null)`, unique(household_id, user_id)
  - `invites(household_id, token text unique not null, created_by, expires_at timestamptz not null, used_by uuid null, used_at timestamptz null)`
  - `categories(household_id, name text not null, type text check in ('income','expense'), icon text, color text, sort_order int default 0)`, unique(household_id, type, name)
  - `transactions(household_id, occurred_at timestamptz not null, amount bigint not null check (amount > 0), type, category_id → categories on delete set null, memo text, merchant text, author_id → auth.users, source text default 'manual' check in ('manual','notification','excel'), status text default 'confirmed' check in ('pending','confirmed'), updated_at)`, index(household_id, occurred_at)
  - `budgets(household_id, year_month text check (~ '^\d{4}-\d{2}$'), category_id → categories on delete cascade, amount bigint check (amount >= 0))`, unique(household_id, year_month, category_id)
  - `is_member(hid uuid) returns boolean` (security definer, `auth.uid()` 기준)
  - RPC: `create_household(p_name text, p_display_name text) returns uuid` — 장부 + owner 멤버 + 기본 카테고리 생성
  - RPC: `create_invite(p_household_id uuid) returns text` — 멤버만 호출 가능, 토큰(랜덤 24바이트 hex), 만료 7일
  - RPC: `accept_invite(p_token text, p_display_name text) returns uuid` — 유효·미사용·미만료일 때만 합류, 사용 처리. 이미 멤버면 장부 id 반환. 실패 시 예외 `'invalid_invite'`
- 기본 카테고리 — 지출: 식비, 카페·간식, 교통, 생활·마트, 주거·통신, 의료·건강, 교육, 쇼핑, 문화·여가, 경조사, 기타 / 수입: 급여, 부수입, 기타수입
- `harness.ts`: `createTestDb(): Promise<{ db, asUser(uid: string|null, fn) , newUser(): Promise<string> }>` — PGlite에 `auth` 스키마, `auth.users(id uuid pk)`, `auth.uid()`(`current_setting('request.jwt.claim.sub', true)` 기반), `authenticated`/`anon` 롤을 만든 뒤 마이그레이션 3개를 순서대로 실행. `asUser`는 트랜잭션 안에서 `set local role authenticated` + 클레임 설정.

- [ ] **Step 1: 실패하는 테스트 작성** (`rls.test.ts`, `rpc.test.ts`)

```ts
test('owner creates household with default categories', ...)        // create_household → categories 14개
test('non-member cannot read household data', ...)                  // 다른 유저: transactions/categories/budgets/members select → 0행
test('non-member cannot insert transaction into other household', ...) // insert → 에러
test('member can read and edit other member transactions', ...)
test('accept_invite joins household and marks invite used', ...)
test('used invite is rejected', ...)                                 // 두 번째 유저 → 'invalid_invite'
test('expired invite is rejected', ...)                              // expires_at 과거로 갱신 후 → 'invalid_invite'
test('non-member cannot create invite', ...)
test('deleting category keeps transactions with null category', ...)
test('amount must be positive', ...)                                 // 0, -1 insert → 에러
test('anon sees nothing', ...)
```

- [ ] **Step 2: `npm test -- tests/db` → 실패 확인**
- [ ] **Step 3: 마이그레이션 작성** — RLS 정책은 테이블마다 `using (is_member(household_id)) with check (is_member(household_id))`. `households`는 `is_member(id)`로 select만, insert/update는 RPC 경유. `invites`는 직접 접근 불가(정책 없음). `household_members`는 select만(멤버끼리 서로 보임).
- [ ] **Step 4: `npm test -- tests/db` → 통과**
- [ ] **Step 5: Commit** `feat(db): schema, RLS and household RPCs`

---

### Task 3: 로그인 + 장부 시작·초대

**Files:**
- Create: `src/lib/supabase.ts`, `src/data/household.ts`, `src/features/auth/LoginPage.tsx`, `src/features/household/OnboardingPage.tsx`, `src/features/household/InvitePage.tsx`, `src/App.tsx`, `src/components/BottomNav.tsx`
- Test: `src/features/household/OnboardingPage.test.tsx`, `src/App.test.tsx`

**Interfaces:**
- Consumes: Task 2 RPC들
- Produces:
  - `supabase` (싱글턴 클라이언트)
  - `useSession(): { session: Session | null; loading: boolean }`
  - `useCurrentHousehold(): { household: { id: string; name: string } | null; members: Member[]; loading: boolean }` — 사용자가 속한 첫 장부(1단계는 장부 1개 가정)
  - `createHousehold(name: string, displayName: string): Promise<string>`
  - `createInviteLink(householdId: string): Promise<string>` → `${location.origin}/invite/${token}`
  - `acceptInvite(token: string, displayName: string): Promise<string>`
- 라우트: `/login`, `/onboarding`, `/invite/:token`, `/`(홈), `/transactions`, `/budgets`, `/stats`, `/settings`. 인증 안 됨 → `/login`(원래 경로를 `?next=`로 보존), 장부 없음 → `/onboarding`.
- 로그인: Supabase 이메일 매직링크(`signInWithOtp`, `emailRedirectTo`= 현재 origin + next). 구글 로그인은 1단계에서 하지 않는다(설정 비용 대비 가치 낮음 — 빌더 결정).

- [ ] **Step 1: 실패하는 테스트** — `src/data/household.ts`를 `vi.mock`으로 대체.

```tsx
test('redirects to /login when signed out', ...)
test('redirects to /onboarding when signed in without household', ...)
test('onboarding submits household name and display name', ...)   // createHousehold('우리집', '아빠') 호출 확인
test('invite page accepts token after login', ...)                 // acceptInvite('tok123', ...) 호출 후 '/'로 이동
test('invite page shows error for invalid invite', ...)            // reject('invalid_invite') → "초대 링크가 만료되었거나 이미 사용되었어요"
```

- [ ] **Step 2: 실패 확인** → **Step 3: 구현** → **Step 4: 통과 확인**
- [ ] **Step 5: Commit** `feat: login, household onboarding and invites`

---

### Task 4: 기록 추가 + 내역 목록

**Files:**
- Create: `src/data/transactions.ts`, `src/data/categories.ts`, `src/features/transactions/AmountKeypad.tsx`, `AddTransactionSheet.tsx`, `TransactionListPage.tsx`, `src/components/MonthPicker.tsx`
- Test: `src/features/transactions/AddTransactionSheet.test.tsx`, `TransactionListPage.test.tsx`

**Interfaces:**
- Consumes: `parseAmountInput`, `formatKRW`, `monthRange`, `useCurrentHousehold`
- Produces:
  - `listTransactions(householdId: string, ym: YearMonth): Promise<Transaction[]>` — `occurred_at` 내림차순
  - `useTransactions(ym: YearMonth)` (TanStack Query, key `['tx', householdId, ym]`)
  - `addTransaction(input: { householdId; type: TxType; amount: number; categoryId: string|null; memo?: string; occurredAt: string }): Promise<Transaction>` — `author_id`는 현재 사용자, `source='manual'`, `status='confirmed'`
  - `updateTransaction(id: string, patch: Partial<...>)`, `deleteTransaction(id: string)`
  - `listCategories(householdId: string): Promise<Category[]>`, `useCategories()`
  - `<MonthPicker value={ym} onChange={...} />`
- 기록 흐름: 하단 + 버튼 → 시트: 지출/수입 토글(기본 지출) → 금액 키패드 → 카테고리 그리드(선택한 type만) → 메모·날짜(기본 지금) → 저장. 저장 후 시트 닫고 해당 월 쿼리 무효화.
- 목록: 날짜별 그룹, 각 행에 카테고리·메모(또는 가맹점)·작성자 이름·금액(지출 빨강 `-`, 수입 파랑 `+`). `status='pending'`이면 "확인 필요" 뱃지. 필터: 카테고리, 멤버. 행 탭 → 같은 시트로 수정/삭제(삭제는 확인 대화상자).

- [ ] **Step 1: 실패하는 테스트**

```tsx
test('save disabled until valid amount and category', ...)
test('saves expense with parsed amount', ...)            // 키패드 1,2,0,0,0 + '식비' → addTransaction({ type:'expense', amount:12000, ... })
test('switching to income shows only income categories', ...)
test('list groups by day and shows author and pending badge', ...)
test('filter by member hides other members rows', ...)
```

- [ ] **Step 2: 실패 확인** → **Step 3: 구현** → **Step 4: 통과 확인**
- [ ] **Step 5: Commit** `feat: add and list transactions`

---

### Task 5: 카테고리 관리 + 월별 예산

**Files:**
- Create: `src/lib/budget.ts`, `src/data/budgets.ts`, `src/features/budgets/BudgetPage.tsx`, `src/features/settings/SettingsPage.tsx`, `src/features/settings/CategoryManager.tsx`
- Modify: `src/data/categories.ts` (create/update/delete 추가)
- Test: `src/lib/budget.test.ts`, `src/features/budgets/BudgetPage.test.tsx`

**Interfaces:**
- Produces:
  - `type BudgetLevel = 'ok' | 'warn' | 'over' | 'none'`
  - `budgetProgress(budget: number | null, spent: number): { ratio: number | null; level: BudgetLevel; remaining: number | null }`
  - `summarizeBudgets(budgets: Budget[], txs: Transaction[], categories: Category[]): Array<{ category: Category; budget: number|null; spent: number; progress: ReturnType<typeof budgetProgress> }>` — 지출만 합산, pending 포함
  - `listBudgets(householdId, ym)`, `upsertBudget(householdId, ym, categoryId, amount)`, `copyBudgetsFromPreviousMonth(householdId, ym): Promise<number>` (복사된 개수)
  - `createCategory`, `updateCategory`, `deleteCategory`
- 예산 화면: 월 선택, 전체 예산 합 대비 전체 지출 막대, 카테고리별 막대(ok 초록 / warn 주황 / over 빨강 + "N원 초과"), 금액 탭해서 수정. 예산 비어 있는 달이면 "지난달 예산 가져오기" 버튼.
- 설정: 카테고리 추가·이름 변경·삭제(삭제 시 "이 카테고리 내역은 미분류로 바뀌어요" 확인), 가족 초대 링크 생성·복사, 멤버 목록, 로그아웃.

- [ ] **Step 1: 실패하는 테스트**

```ts
expect(budgetProgress(100000, 79999).level).toBe('ok')
expect(budgetProgress(100000, 80000).level).toBe('warn')
expect(budgetProgress(100000, 100000).level).toBe('warn')
expect(budgetProgress(100000, 100001)).toEqual({ ratio: 1.00001, level: 'over', remaining: -1 })
expect(budgetProgress(0, 5000).level).toBe('over')
expect(budgetProgress(0, 0)).toEqual({ ratio: null, level: 'ok', remaining: 0 })
expect(budgetProgress(null, 5000)).toEqual({ ratio: null, level: 'none', remaining: null })
test('summarizeBudgets counts pending expenses and ignores income', ...)
test('budget page shows copy-previous button when month empty', ...)
```

- [ ] **Step 2: 실패 확인** → **Step 3: 구현** → **Step 4: 통과 확인**
- [ ] **Step 5: Commit** `feat: categories and monthly budgets`

---

### Task 6: 통계

**Files:**
- Create: `src/lib/stats.ts`, `src/features/stats/StatsPage.tsx`
- Modify: `src/data/transactions.ts` (`listTransactionsBetween(householdId, fromYm, toYm)` 추가)
- Test: `src/lib/stats.test.ts`

**Interfaces:**
- Produces:
  - `monthlyTrend(txs: Transaction[], months: YearMonth[]): Array<{ ym: YearMonth; income: number; expense: number }>` — 데이터 없는 달은 0
  - `categoryShare(txs: Transaction[], categories: Category[]): Array<{ categoryId: string|null; name: string; amount: number; ratio: number }>` — 지출만, 금액 내림차순, null은 "미분류"
  - `memberSpend(txs: Transaction[], members: Member[]): Array<{ userId: string; name: string; amount: number }>`
- 화면: 월 선택. ① 최근 6개월 수입·지출 막대 차트 ② 이번 달 카테고리 비중 도넛 + 목록 ③ 멤버별 지출 막대. 차트 색은 `dataviz` 스킬의 팔레트를 따른다.

- [ ] **Step 1: 실패하는 테스트**

```ts
test('monthlyTrend buckets by KST month and fills empty months', ...)  // '2026-12-31T14:30:00Z' → '2026-12', 빈 달 {income:0, expense:0}
test('categoryShare sorts desc, labels null as 미분류, ratios sum to 1', ...)
test('memberSpend counts expenses only', ...)
```

- [ ] **Step 2: 실패 확인** → **Step 3: 구현** → **Step 4: 통과 확인**
- [ ] **Step 5: Commit** `feat: statistics page`

---

### Task 7: 홈 화면 + PWA + 배포

**Files:**
- Create: `src/features/home/HomePage.tsx`, `public/icons/*`, `README.md`(설정 안내), `public/_redirects`
- Modify: `vite.config.ts` (vite-plugin-pwa)
- Test: `src/features/home/HomePage.test.tsx`

**Interfaces:**
- Consumes: `useTransactions`, `summarizeBudgets`, `formatKRW`
- 홈: 이번 달 수입·지출·잔액 카드, "확인 필요 N건" 배지(있을 때만, 탭하면 내역 목록을 pending 필터로), 예산 경고(warn/over) 상위 3개, 최근 내역 5건.
- PWA: `registerType: 'autoUpdate'`, 이름 "moa 가계부", short_name "moa", `display: 'standalone'`, 192/512 아이콘, 앱 셸만 캐시(Supabase API는 캐시하지 않음).
- `public/_redirects`: `/* /index.html 200` (SPA 라우팅)
- README: Supabase 프로젝트 생성 → SQL Editor에서 마이그레이션 3개 순서대로 실행 → Auth의 Site URL·Redirect URL에 배포 주소 추가 → `.env`에 URL·anon key → `npm run dev`.

- [ ] **Step 1: 실패하는 테스트**

```tsx
test('home shows month totals including pending', ...)
test('home shows pending badge only when pending exist', ...)
test('home lists budget warnings', ...)
```

- [ ] **Step 2: 실패 확인** → **Step 3: 구현** → **Step 4: 통과 확인, `npm run build`가 `dist/sw.js`와 `manifest.webmanifest` 생성**
- [ ] **Step 5: Commit** `feat: home dashboard and PWA`
- [ ] **Step 6: 배포 (사용자 준비물 필요)** — 사용자가 Supabase 프로젝트 URL과 anon key를 주면: 마이그레이션 적용 안내, Cloudflare Pages 프로젝트 `moa` 생성 후 `npx wrangler pages deploy dist --project-name moa`. 배포 주소에서 로그인 → 장부 생성 → 지출 기록 → 두 번째 계정으로 초대 수락 → 같은 내역이 보이는지 확인.
