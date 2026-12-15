-- 2단계: 카드, 알림 원문, 할부, 가맹점 규칙

create table cards (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households(id) on delete cascade,
  owner_id uuid references auth.users(id) on delete set null,
  issuer text not null check (issuer in ('samsung', 'lotte', 'kb', 'nh', 'shinhan', 'hyundai', 'woori', 'hana', 'bc')),
  last4 text check (last4 ~ '^\d{4}$'),
  nickname text,
  created_at timestamptz not null default now()
);

create table installment_plans (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households(id) on delete cascade,
  card_id uuid references cards(id) on delete set null,
  merchant text,
  total_amount bigint not null check (total_amount > 0),
  months int not null check (months > 1),
  approved_at timestamptz not null,
  cancelled_at timestamptz,
  created_at timestamptz not null default now()
);

create table raw_notifications (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households(id) on delete cascade,
  device_user_id uuid default auth.uid() references auth.users(id) on delete set null,
  package_name text not null,
  title text not null default '',
  body text not null,
  posted_at timestamptz not null,
  received_at timestamptz not null default now(),
  content_hash text not null,
  status text not null default 'new' check (status in ('new', 'processing', 'parsed', 'ignored', 'failed')),
  parse_error text,
  transaction_id uuid references transactions(id) on delete set null,
  claimed_at timestamptz,
  unique (household_id, content_hash)
);
create index raw_notifications_status_idx on raw_notifications(household_id, status);

create table merchant_rules (
  household_id uuid not null references households(id) on delete cascade,
  merchant_key text not null,
  category_id uuid not null references categories(id) on delete cascade,
  updated_at timestamptz not null default now(),
  primary key (household_id, merchant_key)
);

alter table transactions
  add column card_id uuid references cards(id) on delete set null,
  add column card_issuer text check (card_issuer in ('samsung', 'lotte', 'kb', 'nh', 'shinhan', 'hyundai', 'woori', 'hana', 'bc')),
  add column card_last4 text,
  add column raw_notification_id uuid unique references raw_notifications(id) on delete set null,
  add column approval_no text,
  add column installment_plan_id uuid references installment_plans(id) on delete cascade,
  add column installment_seq int,
  add column original_currency text,
  add column original_amount numeric,
  add column cancelled_at timestamptz,
  alter column amount drop not null,
  drop constraint transactions_amount_check,
  add constraint transactions_amount_check check (coalesce(amount > 0, status = 'pending'));

-- RLS
alter table cards enable row level security;
alter table installment_plans enable row level security;
alter table raw_notifications enable row level security;
alter table merchant_rules enable row level security;

create policy cards_all on cards for all to authenticated
  using (is_member(household_id)) with check (is_member(household_id));
create policy installment_plans_all on installment_plans for all to authenticated
  using (is_member(household_id)) with check (is_member(household_id));
create policy merchant_rules_all on merchant_rules for all to authenticated
  using (is_member(household_id)) with check (is_member(household_id));
create policy raw_notifications_select on raw_notifications for select to authenticated
  using (is_member(household_id));
create policy raw_notifications_update on raw_notifications for update to authenticated
  using (is_member(household_id)) with check (is_member(household_id));

grant select, insert, update, delete on cards, installment_plans, merchant_rules to authenticated;
-- 원문은 처리 상태 칸만 바꿀 수 있다 (본문·작성 기기 위조 방지)
grant select, update (status, parse_error, transaction_id, claimed_at) on raw_notifications to authenticated;

-- 결제 알림이 아닌 것(예: 일반 카톡)은 본문을 지운다. content_hash는 남아 같은 알림 중복 저장을 막는다
create function wipe_ignored_body() returns trigger language plpgsql as $$
begin
  if new.status = 'ignored' then new.body := ''; new.title := ''; end if;
  return new;
end $$;
create trigger raw_notifications_wipe_ignored before update on raw_notifications
  for each row execute function wipe_ignored_body();
revoke all on cards, installment_plans, merchant_rules, raw_notifications from anon;

-- 알림 원문 저장 (안드로이드 앱·시험 화면)
create function ingest_notification(p_household_id uuid, p_package text, p_title text, p_body text, p_posted_at timestamptz)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  h text := md5(coalesce(p_package, '') || '|' || coalesce(p_title, '') || '|' || coalesce(p_body, '') || '|' || date_trunc('minute', p_posted_at)::text);
  rid uuid;
begin
  if not is_member(p_household_id) then raise exception 'not_member'; end if;
  insert into raw_notifications (household_id, device_user_id, package_name, title, body, posted_at, content_hash)
    values (p_household_id, auth.uid(), p_package, coalesce(p_title, ''), p_body, p_posted_at, h)
    on conflict (household_id, content_hash) do nothing
    returning id into rid;
  if rid is null then
    select id into rid from raw_notifications where household_id = p_household_id and content_hash = h;
  end if;
  return rid;
end $$;

-- 처리할 원문 선점: 새 것, 또는 5분 넘게 처리 중에 멈춘 것
create function claim_notifications(p_household_id uuid, p_limit int default 20)
returns setof raw_notifications language plpgsql security definer set search_path = public as $$
begin
  if not is_member(p_household_id) then raise exception 'not_member'; end if;
  -- 장부 단위 임대: 다른 기기가 처리 중이면(5분 이내) 아무것도 주지 않는다.
  -- 같은 결제가 두 채널로 왔을 때 두 기기가 동시에 처리해 두 건이 생기는 것을 막는다.
  perform pg_advisory_xact_lock(hashtext('claim:' || p_household_id::text));
  if exists (
    select 1 from raw_notifications
    where household_id = p_household_id and status = 'processing' and claimed_at >= now() - interval '5 minutes'
  ) then
    return;
  end if;
  return query
    update raw_notifications r set status = 'processing', claimed_at = now()
    where r.id in (
      select id from raw_notifications
      where household_id = p_household_id
        and (status = 'new' or (status = 'processing' and claimed_at < now() - interval '5 minutes'))
      order by posted_at
      limit p_limit
      for update skip locked
    )
    returning r.*;
end $$;

revoke execute on function ingest_notification(uuid, text, text, text, timestamptz) from public, anon;
revoke execute on function claim_notifications(uuid, int) from public, anon;
grant execute on function ingest_notification(uuid, text, text, text, timestamptz) to authenticated;
grant execute on function claim_notifications(uuid, int) to authenticated;

-- 기존 가계부마다 카드사별 카드 1장씩 기본 등록 (주인 없음 = 알림 받은 사람으로 기록)
insert into cards (household_id, issuer, nickname)
select h.id, c.issuer, c.nickname
from households h
cross join (values ('samsung', '삼성카드'), ('lotte', '롯데카드'), ('kb', '국민카드'), ('nh', '농협카드'),
  ('shinhan', '신한카드'), ('hyundai', '현대카드'), ('woori', '우리카드'), ('hana', '하나카드'), ('bc', 'BC카드')) as c(issuer, nickname)
where not exists (select 1 from cards x where x.household_id = h.id and x.issuer = c.issuer);
