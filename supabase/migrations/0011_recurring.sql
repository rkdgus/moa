-- 고정지출: 매달 정한 날에 자동으로 기록되는 지출 (관리비, 월세, 보험료, 구독료 등)
create table recurring_expenses (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households(id) on delete cascade,
  name text not null check (length(trim(name)) > 0),
  amount bigint not null check (amount > 0),
  category_id uuid references categories(id) on delete set null,
  day_of_month int not null check (day_of_month between 1 and 31),
  payment_method text check (payment_method in ('cash', 'card', 'bank')),
  card_id uuid references cards(id) on delete set null,
  -- 매달 금액이 달라지면 '확인할 결제'로 넣어 금액을 확인받는다
  needs_confirm boolean not null default false,
  -- 이 달부터 기록 ("2026-12")
  start_ym text not null check (start_ym ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

alter table recurring_expenses enable row level security;
create policy recurring_expenses_all on recurring_expenses for all to authenticated
  using (is_member(household_id)) with check (is_member(household_id));
grant select, insert, update, delete on recurring_expenses to authenticated;

-- 고정지출로 생긴 내역: 어느 고정지출의 몇 월 분인지. 같은 달은 한 번만 (여러 폰이 동시에 열어도)
alter table transactions drop constraint if exists transactions_source_check;
alter table transactions add constraint transactions_source_check
  check (source in ('manual', 'notification', 'excel', 'recurring'));
alter table transactions
  add column recurring_id uuid references recurring_expenses(id) on delete set null,
  add column recurring_ym text;
create unique index transactions_recurring_month_idx on transactions(recurring_id, recurring_ym);
