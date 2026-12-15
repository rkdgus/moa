# moa 3단계: 안드로이드 알림 수집 앱 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 안드로이드 폰에 깔린 moa 앱이 카드사 앱·카톡 알림을 잡아, 기기 전용 열쇠로 Supabase에 원문을 보낸다.

**Architecture:** Capacitor 셸이 배포된 웹을 띄우고, Kotlin `NotificationListenerService`가 허용 패키지 알림만 기기 대기열에 넣는다. WorkManager가 anon 키 + 기기 열쇠로 `ingest_notification_with_key` RPC를 호출한다. 웹은 Capacitor 플러그인 `MoaBridge`로 권한 안내·열쇠 저장을 한다.

**Tech Stack:** Capacitor (최신 안정판, `@capacitor/core`, `@capacitor/cli`, `@capacitor/android`), Kotlin, AndroidX WorkManager, androidx.security-crypto, JUnit4; 기존 Vite/React/Vitest/PGlite.

**Spec:** `docs/superpowers/specs/2026-12-15-moa-phase3-android-design.md`

## Global Constraints

- 웹 주소: `https://moa-ledger.pages.dev` (Capacitor `server.url`).
- 앱 ID: `com.moa.ledger`, 앱 이름: `moa`.
- 허용 패키지 = `src/notifications/parse.ts`의 `CARD_APP_PACKAGES` 키 전체 + `KAKAO_PACKAGE`(`com.kakao.talk`). Kotlin·SQL 목록은 이것과 정확히 같아야 한다.
- 열쇠: 32바이트 난수 hex(64자), DB에는 `extensions.digest(key,'sha256')` hex만 저장. 평문은 `register_device`가 한 번만 반환.
- 이 환경은 안드로이드 SDK를 받을 수 없다: Kotlin 컴파일·테스트·APK 빌드는 GitHub Actions에서 확인한다.
- 모든 사용자 문구는 한국어, 금액은 원 단위 정수 (기존 규칙).

## Review Focus

1. 끊은 기기·틀린 열쇠로 보낸 알림 → 저장되지 않고 오류 (Task 1 테스트 `revoked key rejected`).
2. 허용 목록 밖 패키지(카톡 외 메신저 등)를 열쇠로 보냄 → 저장 거부 (Task 1 `non-allowed package rejected`).
3. 웹·Kotlin·SQL의 패키지 목록이 서로 어긋남 → 테스트 실패 (Task 4 `package lists match`).
4. 네트워크 없이 온 알림 → 대기열에 남고, 전송 실패 시 삭제되지 않음 (Task 5 `NotificationQueueTest`, `UploaderTest` 4xx/5xx).
5. 웹을 일반 브라우저로 열었을 때 → "이 폰 알림 연결"·권한 안내가 보이지 않고 오류 없음 (Task 2/3 `not shown on web`).

---

### Task 1: DB — 기기 열쇠 (0006)

**Files:**
- Create: `supabase/migrations/0006_devices.sql`
- Test: `tests/db/devices.test.ts`

**Interfaces:**
- Produces:
  - 테이블 `devices(id uuid pk, household_id uuid fk households on delete cascade, user_id uuid fk auth.users, name text not null, key_hash text not null unique, created_at timestamptz default now(), last_seen_at timestamptz, revoked_at timestamptz)`
  - `register_device(p_household_id uuid, p_name text) returns text` (평문 열쇠) — authenticated, 구성원만.
  - `ingest_notification_with_key(p_key text, p_package text, p_title text, p_body text, p_posted_at timestamptz) returns uuid` — anon·authenticated 실행 가능.
  - `revoke_device(p_device_id uuid) returns void` — 같은 장부 구성원.
  - RLS: `devices` select는 `is_member(household_id)`, 직접 insert/update/delete 권한 없음. `grant select (id, household_id, user_id, name, created_at, last_seen_at, revoked_at) on devices to authenticated` (key_hash 제외).

- [ ] **Step 1: 실패 테스트 작성** (`tests/db/devices.test.ts`, notifications.test.ts의 beforeEach 패턴으로 alice·bob 장부)
  - `register returns key once and stores only hash`: 키 길이 64, `select key_hash from devices`는 authenticated로 permission denied, db 직접 조회 시 key와 다름.
  - `ingest with key stores raw as device owner`: anon(`asUser(null)`)으로 호출 → `raw_notifications.device_user_id = alice`, `devices.last_seen_at` not null. 같은 내용 두 번 → 같은 id.
  - `revoked key rejected`: bob이 `revoke_device` → anon 호출이 `invalid_device_key`로 실패. 틀린 열쇠도 같은 오류.
  - `non-allowed package rejected`: `com.whatsapp` → `package_not_allowed` 오류, 행 없음.
  - `non-member cannot register or revoke`: eve 실패.
  - `anon cannot call register_device`.
- [ ] **Step 2:** `npx vitest run tests/db/devices.test.ts` → FAIL (함수 없음)
- [ ] **Step 3: 마이그레이션 작성.** 기존 `ingest_notification` 본문을 `ingest_raw(p_household_id, p_user_id, ...)` 내부 함수(실행 권한 public 회수)로 옮기고 두 RPC가 이를 호출. 허용 패키지는 `ingest_notification_with_key`에서만 검사 (웹 NotificationLab 시험 입력은 기존 RPC 유지). `revoke execute ... from public, anon` 후 필요한 grant 명시 (0004 관례).
- [ ] **Step 4:** devices 테스트 + 전체 `npx vitest run` → PASS
- [ ] **Step 5:** 커밋 `Add device keys for phone notification ingest`

### Task 2: 웹 — 네이티브 브리지와 기기 데이터

**Files:**
- Modify: `package.json` (`@capacitor/core`)
- Create: `src/native/moaBridge.ts`, `src/data/devices.ts`
- Test: `src/native/moaBridge.test.ts`

**Interfaces:**
- Produces (`src/native/moaBridge.ts`):
  ```ts
  export interface BridgeStatus { listenerEnabled: boolean; batteryOptimizationIgnored: boolean; connected: boolean; queued: number; lastSentAt: string | null }
  export interface MoaBridgePlugin {
    getStatus(): Promise<BridgeStatus>
    openListenerSettings(): Promise<void>
    requestIgnoreBatteryOptimization(): Promise<void>
    connect(opts: { deviceKey: string; supabaseUrl: string; anonKey: string }): Promise<void>
    disconnect(): Promise<void>
  }
  export const isNativeApp: () => boolean   // Capacitor.isNativePlatform()
  export const MoaBridge: MoaBridgePlugin    // registerPlugin<MoaBridgePlugin>('MoaBridge')
  ```
- Produces (`src/data/devices.ts`): `interface Device { id; household_id; user_id; name; created_at; last_seen_at: string|null; revoked_at: string|null }`, `useDevices(householdId)` (query key `['devices', householdId]`, `revoked_at is null`만), `registerDevice(householdId, name): Promise<string>`, `revokeDevice(id): Promise<void>`, `connectThisPhone(householdId, name): Promise<void>` (registerDevice → `MoaBridge.connect` with `import.meta.env.VITE_SUPABASE_URL/ANON_KEY`).
- [ ] **Step 1: 실패 테스트**: `isNativeApp()`가 jsdom에서 false; `connectThisPhone`이 register 결과 키로 `MoaBridge.connect`를 부르는지 (supabase rpc와 MoaBridge를 vi.mock).
- [ ] **Step 2:** 실행 → FAIL
- [ ] **Step 3:** `npm i @capacitor/core` 후 구현.
- [ ] **Step 4:** 실행 → PASS, `npx tsc -b` 통과
- [ ] **Step 5:** 커밋

### Task 3: 웹 — 설정 화면과 권한 안내

**Files:**
- Create: `src/features/settings/DeviceManager.tsx`, `src/app/NativeSetupBanner.tsx`
- Modify: `src/features/settings/SettingsPage.tsx` (카드 섹션 뒤에 `<section><h2>알림 받는 폰</h2><DeviceManager/></section>`), `src/App.tsx` (`RequireHousehold`에 `<NativeSetupBanner/>`)
- Test: `src/features/settings/DeviceManager.test.tsx`, `src/app/NativeSetupBanner.test.tsx`

**Interfaces:** Consumes Task 2 전부.

화면 문구 (정확히):
- DeviceManager 목록 행: `{name} · {주인 이름} · 마지막 수신 {yyyy.MM.dd HH:mm | '아직 없음'}` + 버튼 `끊기` (confirm `이 폰에서 오는 알림을 더 받지 않을까요?`).
- 앱 안에서 `connected=false`: 버튼 `이 폰 알림 연결` (이름 기본값 `{내 이름}의 폰`). 연결 후 문구 `이 폰의 카드 알림이 가계부로 들어와요`. `connected=true`면 `대기 중 {queued}건 · 마지막 전송 {시각|'아직 없음'}`과 `이 폰 연결 해제`(disconnect + 해당 기기 revoke — 기기 id는 connect 시 localStorage `moa.deviceId`에 저장).
- 웹 브라우저: 버튼 대신 `알림 자동 기록은 안드로이드 moa 앱에서 연결할 수 있어요`.
- NativeSetupBanner (앱 안 + `listenerEnabled=false` 또는 `connected=false` 또는 배터리 미예외일 때만): 각각 `카드 알림을 읽으려면 알림 접근을 허용해 주세요` [`허용하러 가기`], `설정에서 이 폰 알림을 연결해 주세요` [`연결하기` → /settings], `알림이 빠지지 않게 배터리 최적화에서 빼 주세요` [`설정 열기`]. 앱이 다시 보일 때(`visibilitychange`) 상태 새로 조회.
- [ ] **Step 1: 실패 테스트**: `not shown on web`(isNativeApp false → 배너 없음, 안내 문구 보임); 네이티브 mock에서 권한 꺼짐 → 배너 문구와 버튼 클릭 시 `openListenerSettings` 호출; `이 폰 알림 연결` 클릭 → `connectThisPhone('h1', '엄마의 폰')`; 목록 `끊기` → `revokeDevice('d1')`.
- [ ] **Step 2:** 실행 → FAIL
- [ ] **Step 3:** 구현 (기존 `Button`, `Page`, `renderWithApp` 패턴)
- [ ] **Step 4:** 전체 테스트·tsc·build PASS
- [ ] **Step 5:** 커밋

### Task 4: Capacitor 안드로이드 셸 + 패키지 목록 일치 검사

**Files:**
- Modify: `package.json` (`@capacitor/cli`, `@capacitor/android` dev/dep, script `"cap:sync": "cap sync android"`)
- Create: `capacitor.config.ts`, `android/` (`npx cap add android` 생성물), `android/app/src/main/java/com/moa/ledger/AllowedPackages.kt`
- Test: `src/notifications/packages.consistency.test.ts`

**Interfaces:**
- Produces: `object AllowedPackages { val ALL: Set<String> }` (Kotlin), capacitor config `{ appId: 'com.moa.ledger', appName: 'moa', webDir: 'dist', server: { url: 'https://moa-ledger.pages.dev', androidScheme: 'https' } }`.
- [ ] **Step 1: 실패 테스트** `package lists match`: `CARD_APP_PACKAGES` 키 + `KAKAO_PACKAGE` 집합 == `AllowedPackages.kt` 안 따옴표 문자열 집합 == `0006_devices.sql`의 허용 목록 문자열 집합 (파일을 읽어 정규식 `"([a-zA-Z0-9_.]+)"` / `'([a-zA-Z0-9_.]+)'` 추출, SQL은 `-- allowed-packages:start`/`end` 주석 사이만).
- [ ] **Step 2:** 실행 → FAIL
- [ ] **Step 3:** Capacitor 설치, `npx cap add android`, `AllowedPackages.kt` 작성, Task 1 SQL에 표시 주석 추가.
- [ ] **Step 4:** 테스트 PASS, `npm run build` 후 `npx cap sync android` 성공
- [ ] **Step 5:** 커밋 (android/의 build 산출물은 `.gitignore`가 Capacitor 기본값으로 제외)

### Task 5: Kotlin — 알림 수집·대기열·전송·플러그인

**Files (모두 `android/app/src/main/java/com/moa/ledger/`):**
- Create: `CapturedNotification.kt`, `NotificationQueue.kt`, `Uploader.kt`, `UploadWorker.kt`, `MoaListenerService.kt`, `MoaBridgePlugin.kt`, `BridgeStore.kt`
- Modify: `MainActivity.kt` (`registerPlugin(MoaBridgePlugin::class.java)` before `super.onCreate`), `android/app/src/main/AndroidManifest.xml`, `android/app/build.gradle` (workmanager, security-crypto, junit, org.json 테스트용 `org.json:json`)
- Test: `android/app/src/test/java/com/moa/ledger/{NotificationQueueTest,UploaderTest,CapturedNotificationTest}.kt`

**Interfaces:**
- `data class CapturedNotification(val packageName: String, val title: String, val body: String, val postedAtMillis: Long)`; `fun from(pkg, title: CharSequence?, text: CharSequence?, bigText: CharSequence?, postedAt): CapturedNotification?` — 허용 패키지 아니면 null, body는 bigText 우선, 빈 본문이면 null, 그룹 요약 알림 제외는 서비스에서.
- `class NotificationQueue(dir: File)`: `add(n)`, `peekAll(): List<Pair<String, CapturedNotification>>`, `remove(id)`, `size()` — 알림 하나당 JSON 파일 하나 (원자적 rename), 최대 500건 넘으면 가장 오래된 것 삭제.
- `class Uploader(val post: (url: String, headers: Map<String,String>, body: String) -> Int)`: `fun send(cfg: BridgeConfig, n): Result` where `Result = Sent | Retry | Drop`. URL `${supabaseUrl}/rest/v1/rpc/ingest_notification_with_key`, 헤더 `apikey`, `Authorization: Bearer {anonKey}`, `Content-Type: application/json`; 본문 키 `p_key, p_package, p_title, p_body, p_posted_at`(ISO-8601 UTC). 2xx→Sent; 400/401/403/404→Drop (재시도해도 안 되는 오류, `BridgeStore.lastError`에 기록); 408/429/5xx/네트워크 예외→Retry.
- `UploadWorker` (CoroutineWorker): 대기열 전부 순서대로 send, Retry 하나라도 있으면 `Result.retry()` (지수 백오프 30초). 고유 작업 이름 `moa-upload`, `ExistingWorkPolicy.APPEND_OR_REPLACE`, 네트워크 연결 제약.
- `MoaListenerService.onNotificationPosted`: `FLAG_GROUP_SUMMARY` 제외 → `from(...)` → 연결 안 돼 있으면 버림 → queue.add → UploadWorker 예약.
- `BridgeStore`: EncryptedSharedPreferences에 `deviceKey, supabaseUrl, anonKey, lastSentAt, lastError`.
- `MoaBridgePlugin` (`@CapacitorPlugin(name = "MoaBridge")`): Task 2 `MoaBridgePlugin` 인터페이스와 같은 메서드·같은 필드명. `listenerEnabled`는 `NotificationManagerCompat.getEnabledListenerPackages(ctx).contains(packageName)`.
- Manifest: 서비스 `android:permission="android.permission.BIND_NOTIFICATION_LISTENER_SERVICE"`, intent-filter `android.service.notification.NotificationListenerService`; 권한 `INTERNET`, `REQUEST_IGNORE_BATTERY_OPTIMIZATIONS`.
- [ ] **Step 1: 실패 JVM 테스트**
  - `CapturedNotificationTest`: 카톡 허용, `com.whatsapp` null, bigText 우선, 빈 본문 null.
  - `NotificationQueueTest` (TemporaryFolder): add→peekAll 순서 유지, remove 후 size, 501건 넣으면 500건·첫 건 삭제.
  - `UploaderTest`: 가짜 post로 URL·헤더·JSON 키 검증; 201→Sent, 503→Retry, 예외→Retry, 401→Drop.
- [ ] **Step 2–4:** 이 환경에서는 실행 불가 → Task 6 CI에서 `./gradlew testDebugUnitTest` 로 FAIL→PASS 확인 (테스트 먼저 커밋해 CI 빨간불을 본 뒤 구현 커밋).
- [ ] **Step 5:** 커밋

### Task 6: CI 빌드·릴리스와 설치 안내

**Files:**
- Create: `.github/workflows/android.yml`, `docs/android-install.md`
- Modify: `android/app/build.gradle` (release signingConfig: 환경변수 `MOA_KEYSTORE_FILE`, `MOA_KEYSTORE_PASSWORD`, alias `moa`; 없으면 debug 서명), `README.md`

워크플로:
- 트리거: `push` (branches `main`, `claude/**`, paths `android/**`, `src/native/**`, `capacitor.config.ts`, `.github/workflows/android.yml`), `push tags 'v*'`, `workflow_dispatch`.
- 단계: checkout → setup-node 22 → `npm ci` → `npx cap sync android` → setup-java temurin 21 → `./gradlew testDebugUnitTest` → 비밀값 있으면 keystore 복원(`MOA_KEYSTORE_B64` base64 디코드) → `./gradlew assembleRelease` → artifact 업로드; 태그면 `softprops/action-gh-release`로 `moa-{tag}.apk` 첨부 (`permissions: contents: write`).
- 서명 키: 로컬에서 `keytool -genkeypair -alias moa -keyalg RSA -keysize 2048 -validity 36500` 생성, 사용자에게 파일 전달 + GitHub 비밀값 `MOA_KEYSTORE_B64`, `MOA_KEYSTORE_PASSWORD` 등록 안내 (이 환경의 gh는 인증 불가). 키는 저장소에 커밋하지 않는다.
- `docs/android-install.md`: APK 받기 → "출처를 알 수 없는 앱" 허용 → 설치 → 로그인 → 알림 접근 허용 → 설정에서 "이 폰 알림 연결" → 배터리 최적화 해제 → 설정의 "카드 알림 시험"/최근 알림으로 확인.
- [ ] **Step 1:** 워크플로 push → Actions에서 Task 5 테스트가 실패(구현 전)하는지 확인
- [ ] **Step 2:** Task 5 구현 push → `testDebugUnitTest`·`assembleRelease` 성공
- [ ] **Step 3:** 커밋

## 실행 순서 메모
Task 1 → 2 → 3 → 4 → (Task 5 테스트 + Task 6 워크플로) → Task 5 구현. 0006 SQL은 main 합치기 전에 사용자가 SQL Editor에서 실행.
