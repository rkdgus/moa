# moa 디자인 개편 (C형) + 결제수단별 사용액 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 모든 화면을 시안 C(따뜻한 타일) 스타일로 바꾸고, 직접 입력에 결제수단을 받아 홈·통계에 결제수단별 지출을 보여 준다.

**Architecture:** Tailwind v4 `@theme`에 C형 색·글꼴을 정의하고 공통 부품(`src/components/ui.tsx`, `BottomNav`, `AddFab`)을 바꾼 뒤 화면을 차례로 손본다. 결제수단은 `transactions.payment_method` 컬럼(0007) + 순수 함수 `paymentMethodShare`로 집계한다.

**Tech Stack:** 기존 Vite/React/Tailwind v4/Recharts/Vitest, 추가: `pretendard`(글꼴), `lucide-react`(아이콘).

**Spec:** `docs/superpowers/specs/2026-12-16-moa-redesign-c-design.md`

## Global Constraints

- 색: 바탕 `#FAF6F0`, 글자 `#2B2118`, 보조 `#9A8B7A`, 카드 흰색 둥근 28px, 타일 복숭아 `#FFD8A8`·하늘 `#D8EEFF`·민트 `#DDF4E4`·라벤더 `#EDE4FF`·장미 `#FFE1E6`, 진한 타일 `#2B2118`, 수입 `#1D4ED8`, 초과/삭제 `#BE123C`, 예산 링 `#F6B26B`.
- 글꼴 Pretendard는 npm으로 포함 (외부 CDN 금지). 금액은 `tabular-nums` + 굵게.
- 화면 구성·흐름·기존 테스트가 검사하는 문구/역할(role, label)은 바꾸지 않는다. 기존 테스트 전부 통과 유지.
- 결제수단 묶음 규칙(지출만, `cancelled_at` 있는 행·금액 null 제외): `card_id` → 그 카드 / `card_issuer` → 카드사 이름 / `payment_method='cash'` → `현금` / 나머지 → `미지정`. 금액 큰 순.
- 카드 표시 이름: 별칭 있으면 별칭, 없으면 `카드사이름` + (끝4자리 있으면 ` 1234`).

## Review Focus

1. 작은 폰(360px)에서 900만 원대 금액이 타일에서 줄바꿈/잘림 → 한 줄 유지(글자 축소) (Task 4 `home tiles keep long amounts on one line`).
2. 삭제된 카드(`card_id`가 카드 목록에 없음) 내역 → `card_issuer`로 카드사 이름 표시, 없으면 `미지정` (Task 1 `deleted card falls back to issuer`).
3. 취소된 알림 내역·금액 없는 내역 → 결제수단 합계에서 빠짐 (Task 1 `skips cancelled and null amounts`).
4. 수입 내역을 직접 입력할 때 결제수단 칩 → 숨김, 저장값 null (Task 3 `income hides payment method`).
5. 기존 내역 수정 시 결제수단 기본값 → 저장된 값 유지(미지정이면 미선택) (Task 3 `editing keeps stored method`).

---

### Task 1: 결제수단 데이터·집계

**Files:**
- Create: `supabase/migrations/0007_payment_method.sql`
- Modify: `src/lib/types.ts`, `src/lib/stats.ts`, `src/data/transactions.ts`
- Test: `src/lib/stats.test.ts` (기존 파일에 추가), `tests/db/payment.test.ts`

**Interfaces:**
- Produces:
  - `Transaction.payment_method?: 'cash' | 'card' | null`, `Transaction.cancelled_at?: string | null`
  - `cardLabel(card: Card): string`
  - `paymentMethodShare(txs: Transaction[], cards: Card[]): Array<{ key: string; label: string; amount: number; ratio: number }>` — key: `card:<id>` / `issuer:<issuer>` / `cash` / `none`
  - `NewTransaction.paymentMethod?: 'cash' | 'card' | null`, `NewTransaction.cardId?: string | null`; `TransactionPatch`/`ConfirmPatch`에 `payment_method`, `card_id`, `card_issuer` 추가 (선택적)
  - 0007: `alter table transactions add column payment_method text check (payment_method in ('cash','card'))`; 알림으로 생긴 기존 행 `update ... set payment_method='card' where source='notification'`.
- [ ] Step 1: 테스트 — `paymentMethodShare`: 카드 2장+현금+미지정 합계·순서·ratio; `deleted card falls back to issuer`; `skips cancelled and null amounts`; 수입 제외. `cardLabel`: 별칭 우선, 없으면 `국민카드 1234`. DB: `payment_method` 'cash' 저장 가능, 'x' 거부.
- [ ] Step 2: 실행 → FAIL
- [ ] Step 3: 구현 (COLS에 `payment_method` 추가, `addTransaction`이 `payment_method`, `card_id`, `card_issuer` 저장 — 카드면 카드의 issuer)
- [ ] Step 4: PASS, 전체 테스트 PASS
- [ ] Step 5: 커밋

### Task 2: 스타일 기초 (테마·글꼴·공통 부품·탭)

**Files:**
- Modify: `package.json` (`pretendard`, `lucide-react`), `src/index.css`, `src/components/ui.tsx`, `src/components/BottomNav.tsx`, `src/features/transactions/AddFab.tsx`, `index.html`(theme-color `#FAF6F0`), `vite.config.ts`(manifest theme/background)
- Create: `src/components/CategoryIcon.tsx`
- Test: `src/components/ui.test.tsx`

**Interfaces:**
- Produces:
  - `@theme` 색 이름: `--color-cream`, `--color-ink`, `--color-muted`, `--color-peach`, `--color-sky`, `--color-mint`, `--color-lavender`, `--color-rose`, `--color-income`, `--color-danger`, `--color-ring`; `--font-sans`: Pretendard.
  - `Card({ children, className })` (흰 둥근 28px, padding 18px), `Tile({ tone: 'ink'|'peach'|'sky'|'mint'|'lavender'|'rose', children, className })`
  - `Button` variant 유지(primary=ink 배경 크림 글자, ghost=흰 배경, danger=장미 배경 danger 글자), `Field`(흰 배경, 테두리 없음, 둥근 16px)
  - `CategoryIcon({ icon: string | null, index: number, size?: 'sm'|'md' })` — 파스텔 5색(peach, mint, sky, lavender, rose)을 `index % 5`로.
  - AddFab: 알약 `＋ 기록`, aria-label 기존 값 유지.
- [ ] Step 1: 테스트 — `CategoryIcon` index 0→peach 클래스, 5→peach, 이모지 표시, icon null이면 `•`; `Tile tone="ink"` 클래스.
- [ ] Step 2: FAIL → Step 3 구현 → Step 4 전체 PASS + build
- [ ] Step 5: 커밋

### Task 3: 입력 창 결제수단 + 화면 스타일 (입력 창·키패드·내역)

**Files:**
- Modify: `src/features/transactions/AddTransactionSheet.tsx`, `AmountKeypad.tsx`, `TransactionRow.tsx`, `TransactionListPage.tsx`
- Test: `src/features/transactions/AddTransactionSheet.test.tsx` (추가)

**Interfaces:** Consumes Task 1 (`NewTransaction.paymentMethod/cardId`, `cardLabel`), Task 2 (부품), `useCards()` (`src/data/cards.ts`).

- 결제수단 칩 그룹 `aria-label="결제수단"`: `현금` + 각 카드 `cardLabel`. 지출일 때만 보임.
- 새 입력 기본 `현금`. 수정 시 저장된 값(카드면 그 카드, cash면 현금, null이면 미선택).
- 저장: 현금 → `paymentMethod:'cash', cardId:null`; 카드 → `paymentMethod:'card', cardId`. 수입 → 둘 다 null.
- TransactionRow: `CategoryIcon` + 가맹점/메모 + 보조줄(카테고리 · 작성자 · 결제수단 이름).
- [ ] Step 1: 테스트 — `saves card payment` (카드 칩 클릭 → `paymentMethod:'card', cardId:'card1'`), 기본 현금 저장, `income hides payment method`, `editing keeps stored method`.
- [ ] Step 2: FAIL → 3 구현 → 4 전체 PASS → 5 커밋

### Task 4: 홈 (시안 C)

**Files:**
- Modify: `src/features/home/HomePage.tsx`
- Test: `src/features/home/HomePage.test.tsx` (추가)

- 맨 위: `우리집 가계부`(보조) + `N월`(큰 글자).
- 벤토: 왼쪽 큰 ink 타일 = `이번 달 쓴 돈` + 링(예산 항목 중 ratio 가장 큰 것: `{카테고리} 예산`, `사용/예산원`; 예산 없으면 링 대신 `예산을 정해 보세요` 링크), 오른쪽 위 peach 타일 = `확인할 결제` `N건 →`(0건이면 `없음`), 오른쪽 아래 sky 타일 = `수입`.
- 기존 aria-label `수입`/`지출`/`잔액`과 예산 경고 목록(`aria-label="예산 경고"`)은 테스트가 쓰므로 유지(잔액은 sky 타일 아래 작은 글씨).
- `결제수단별` 카드: `paymentMethodShare` 상위 4 + 나머지 `기타`, 각 줄 이름·금액·얇은 막대.
- `최근 내역` 카드.
- 금액 글자: 타일 안에서 `whitespace-nowrap`, 10자 넘으면 한 단계 작은 글자.
- [ ] Step 1: 테스트 — `home shows payment method breakdown` (국민카드/현금/미지정 금액 표시), `home tiles keep long amounts on one line` (9,876,543원 요소가 nowrap 클래스), 기존 테스트 유지.
- [ ] Step 2–5: FAIL → 구현 → PASS → 커밋

### Task 5: 나머지 화면 + 통계 결제수단

**Files:**
- Modify: `src/features/stats/StatsPage.tsx`, `src/features/budgets/BudgetPage.tsx`, `src/features/settings/*.tsx`, `src/features/auth/LoginPage.tsx`, `src/features/household/*.tsx`, `src/app/NativeSetupBanner.tsx`
- Test: `src/features/stats/StatsPage.test.tsx` (새로)

- 통계: 차트 색 팔레트 ink/peach/sky/mint/lavender/rose, `결제수단별` 가로 막대 섹션(전부).
- 나머지: `Card` 감싸기, 노란 배너는 peach 타일, 빨강은 danger.
- [ ] Step 1: 테스트 — `stats shows payment method section` (제목 `결제수단별`, 현금 금액).
- [ ] Step 2–5: FAIL → 구현 → PASS → 커밋

### Task 6: 화면 캡처 확인

- [ ] Playwright로 로그인·홈·내역·입력 창·예산·통계·설정을 390×844(배율 2), 홈은 360폭도 캡처 — supabase를 가로채 가짜 데이터로 (`page.route('**/rest/v1/**')`, 세션은 localStorage에 가짜 토큰). 시안과 비교해 어긋남 수정 후 사용자에게 전송.
- [ ] 전체 테스트·tsc·build 통과 확인 후 커밋.
