# moa

우리 가족 가계부. 컴퓨터 브라우저와 핸드폰(PWA로 설치)에서 같은 장부를 함께 씁니다.

- 설계: `docs/superpowers/specs/2026-12-15-moa-household-ledger-design.md`
- 1단계 계획: `docs/superpowers/plans/2026-12-15-moa-phase1-core-web.md`

## 기술 스택

React + TypeScript + Vite, Tailwind CSS, TanStack Query, Recharts, Supabase(Postgres·Auth·RLS), vite-plugin-pwa

## 처음 설정

1. [Supabase](https://supabase.com)에서 새 프로젝트를 만듭니다 (리전: Seoul 추천).
2. **SQL Editor**에서 `supabase/migrations/` 파일을 번호 순서대로 하나씩 실행합니다.
   - `0001_schema.sql` → `0002_rls.sql` → `0003_rpc.sql` → `0004_grants.sql` → `0005_notifications.sql` → `0006_devices.sql`
3. **Authentication → URL Configuration**
   - Site URL: 배포 주소 (예: `https://moa.pages.dev`)
   - Redirect URLs: `https://(배포 주소)/**` 와 `http://localhost:5173/**` (초대 링크 `/invite/...`로 돌아오려면 `/**`가 필요해요)
4. **Project Settings → API**에서 Project URL과 anon public key를 복사해 `.env`를 만듭니다.

   ```
   VITE_SUPABASE_URL=https://xxxx.supabase.co
   VITE_SUPABASE_ANON_KEY=eyJ...
   ```

### 로그인 메일 설정 (안드로이드 앱용)
앱 안에서는 메일 링크가 앱으로 돌아오지 않으므로 메일의 숫자 코드로 로그인합니다.
Supabase → Authentication → Emails(Email Templates) → **Magic Link** 본문에 `{{ .Token }}` 을 넣어 주세요. 예: `<p>로그인 코드: <b>{{ .Token }}</b></p>`

## 개발

```bash
npm install
npm run dev      # http://localhost:5173
npm test         # 단위 테스트 + DB 권한(RLS) 테스트 (PGlite)
npm run build
```

## 배포 (Cloudflare Pages)

주소: https://moa-ledger.pages.dev

GitHub `main`에 올리면 Cloudflare Pages(`moa-ledger`)가 자동으로 `npm run build` 후 `dist`를 배포합니다.
빌드 변수 `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `NODE_VERSION=22`는 Pages 프로젝트 설정에 있습니다.
404.html이 없으므로 Pages가 모든 경로에 index.html을 돌려줘 SPA 라우팅이 동작합니다.

## 핸드폰에 설치

- 안드로이드 Chrome: 배포 주소 접속 → 메뉴 → **홈 화면에 추가**(앱 설치)
- 카드 알림 자동 기록: 안드로이드 moa 앱 설치 → [설치 안내](docs/android-install.md)
- 가족 초대: 설정 → **가족 초대 링크 만들기** → 링크를 보내면 상대가 로그인 후 참여

## 안드로이드 앱 (카드 알림 수집)

- `android/`는 Capacitor 프로젝트입니다. 앱은 배포된 웹(`https://moa-ledger.pages.dev`)을 띄우고, 네이티브 코드는 알림 수집(`MoaListenerService`)과 전송(`UploadWorker`)만 합니다.
- 로컬 명령: Capacitor CLI는 Node 24 이상이 필요합니다 (`npm run cap:sync`).
- 빌드: GitHub Actions(`.github/workflows/android.yml`)가 Kotlin 단위 테스트와 APK 빌드를 합니다. `android/RELEASE_VERSION`의 버전 릴리스가 아직 없으면 main 빌드가 `v{버전}` 릴리스를 만들고 APK를 붙입니다. 새 APK가 필요하면 이 버전을 올려 main에 합치세요.
- 서명: 저장소 비밀값 `MOA_KEYSTORE_B64`(keystore 파일 base64), `MOA_KEYSTORE_PASSWORD`. 없으면 debug 키로 서명되어 업데이트 설치가 안 됩니다.
