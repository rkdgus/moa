-- 로그인 사용자에게 표 접근 권한을 명시적으로 준다.
-- (최근 Supabase 새 프로젝트는 SQL로 만든 표를 Data API에 자동으로 열지 않는다)
-- 실제로 어떤 행을 볼 수 있는지는 RLS 정책이 결정한다. anon에는 아무 권한도 주지 않는다.

grant usage on schema public to authenticated;

grant select on households to authenticated;
grant select on household_members to authenticated;
grant select, insert, update, delete on categories to authenticated;
grant select, insert, update, delete on transactions to authenticated;
grant select, insert, update, delete on budgets to authenticated;
-- invites: 권한 없음 (RPC로만 접근)

revoke all on households, household_members, invites, categories, transactions, budgets from anon;
