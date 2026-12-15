# moa

우리 가족 가계부. 컴퓨터 브라우저와 핸드폰(PWA로 설치)에서 같은 장부를 함께 씁니다.

- 설계: `docs/superpowers/specs/2026-12-15-moa-household-ledger-design.md`
- 1단계 계획: `docs/superpowers/plans/2026-12-15-moa-phase1-core-web.md`

## 기술 스택

React + TypeScript + Vite, Tailwind CSS, TanStack Query, Recharts, Supabase(Postgres·Auth·RLS), vite-plugin-pwa

## 처음 설정

1. [Supabase](https://supabase.com)에서 새 프로젝트를 만듭니다 (리전: Seoul 추천).
2. **SQL Editor**에서 `supabase/migrations/` 파일을 번호 순서대로 하나씩 실행합니다.
   - `0001_schema.sql` → `0002_rls.sql` → `0003_rpc.sql`
3. **Authentication → URL Configuration**
   - Site URL: 배포 주소 (예: `https://moa.pages.dev`)
   - Redirect URLs: `https://(배포 주소)/**` 와 `http://localhost:5173/**` (초대 링크 `/invite/...`로 돌아오려면 `/**`가 필요해요)
4. **Project Settings → API**에서 Project URL과 anon public key를 복사해 `.env`를 만듭니다.

   ```
   VITE_SUPABASE_URL=https://xxxx.supabase.co
   VITE_SUPABASE_ANON_KEY=eyJ...
   ```

## 개발

```bash
npm install
npm run dev      # http://localhost:5173
npm test         # 단위 테스트 + DB 권한(RLS) 테스트 (PGlite)
npm run build
```

## 배포 (Cloudflare Workers)

GitHub `main`에 올리면 Cloudflare Workers Builds가 자동으로 `npm run build` → `npx wrangler deploy` 합니다.
설정은 `wrangler.jsonc`(정적 자산 `dist`, SPA 라우팅). 빌드 변수 `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `NODE_VERSION=22`는 Cloudflare 대시보드의 Worker `moa` → Settings → Build에 있습니다.

## 핸드폰에 설치

- 안드로이드 Chrome: 배포 주소 접속 → 메뉴 → **홈 화면에 추가**(앱 설치)
- 가족 초대: 설정 → **가족 초대 링크 만들기** → 링크를 보내면 상대가 로그인 후 참여
