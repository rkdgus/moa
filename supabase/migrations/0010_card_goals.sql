-- 카드 실적 목표: 한 달에 이만큼 써야 혜택을 받는 금액 (원). 비워 두면 실적을 따지지 않는다
alter table cards add column if not exists monthly_goal bigint check (monthly_goal > 0);
