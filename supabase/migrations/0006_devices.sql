-- 3단계: 폰 전용 열쇠로 알림 원문 받기

create table devices (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (length(name) between 1 and 40),
  key_hash text not null unique,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz,
  revoked_at timestamptz
);
create index devices_household_idx on devices(household_id);

alter table devices enable row level security;
create policy devices_select on devices for select to authenticated using (is_member(household_id));
-- 열쇠 해시는 내주지 않는다 (기본 권한이 남아 있는 프로젝트 대비 먼저 모두 회수)
revoke all on devices from anon, authenticated;
grant select (id, household_id, user_id, name, created_at, last_seen_at, revoked_at) on devices to authenticated;

-- 원문 저장 (내부용): 같은 내용이 같은 분에 다시 오면 기존 id
create function ingest_raw(p_household_id uuid, p_user_id uuid, p_package text, p_title text, p_body text, p_posted_at timestamptz)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  h text := md5(coalesce(p_package, '') || '|' || coalesce(p_title, '') || '|' || coalesce(p_body, '') || '|' || date_trunc('minute', p_posted_at)::text);
  rid uuid;
begin
  insert into raw_notifications (household_id, device_user_id, package_name, title, body, posted_at, content_hash)
    values (p_household_id, p_user_id, p_package, coalesce(p_title, ''), p_body, p_posted_at, h)
    on conflict (household_id, content_hash) do nothing
    returning id into rid;
  if rid is null then
    select id into rid from raw_notifications where household_id = p_household_id and content_hash = h;
  end if;
  return rid;
end $$;
revoke execute on function ingest_raw(uuid, uuid, text, text, text, timestamptz) from public, anon, authenticated;

create or replace function ingest_notification(p_household_id uuid, p_package text, p_title text, p_body text, p_posted_at timestamptz)
returns uuid language plpgsql security definer set search_path = public as $$
begin
  if not is_member(p_household_id) then raise exception 'not_member'; end if;
  return ingest_raw(p_household_id, auth.uid(), p_package, p_title, p_body, p_posted_at);
end $$;

create function register_device(p_household_id uuid, p_name text)
returns table (device_id uuid, device_key text) language plpgsql security definer set search_path = public as $$
declare
  k text := encode(extensions.gen_random_bytes(32), 'hex');
begin
  if auth.uid() is null or not is_member(p_household_id) then raise exception 'not_member'; end if;
  insert into devices (household_id, user_id, name, key_hash)
    values (p_household_id, auth.uid(), p_name, encode(extensions.digest(k, 'sha256'), 'hex'))
    returning id into device_id;
  device_key := k;
  return next;
end $$;

create function revoke_device(p_device_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  hid uuid;
begin
  select household_id into hid from devices where id = p_device_id;
  if hid is null or not is_member(hid) then raise exception 'not_member'; end if;
  update devices set revoked_at = coalesce(revoked_at, now()) where id = p_device_id;
end $$;

create function ingest_notification_with_key(p_key text, p_package text, p_title text, p_body text, p_posted_at timestamptz)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  d devices;
begin
  select * into d from devices
    where key_hash = encode(extensions.digest(coalesce(p_key, ''), 'sha256'), 'hex') and revoked_at is null;
  if d.id is null then raise exception 'invalid_device_key'; end if;
  if p_package not in (
    -- allowed-packages:start (src/notifications/parse.ts 의 CARD_APP_PACKAGES + 카카오톡과 같아야 함)
    'kr.co.samsungcard.mpocket',
    'com.lcacApp', 'com.lotte.lottesmartpay',
    'com.kbcard.cxh.appcard', 'com.kbcard.kbkookmincard',
    'nh.smart.card', 'nh.smart.nhallonepay', 'com.nh.cashcardapp',
    'com.shcard.smartpay', 'com.shinhancard.smartshinhan',
    'com.hyundaicard.appcard',
    'com.wooricard.smartapp', 'com.wooricard.wpay',
    'com.hanaskcard.paycla', 'com.hanaskcard.rocomo.potal',
    'com.bccard.bcpaybooc', 'kvp.jjy.MispAndroid320',
    'com.kakao.talk'
    -- allowed-packages:end
  ) then raise exception 'package_not_allowed'; end if;
  update devices set last_seen_at = now() where id = d.id;
  return ingest_raw(d.household_id, d.user_id, p_package, p_title, p_body, p_posted_at);
end $$;

revoke execute on function register_device(uuid, text) from public, anon;
revoke execute on function revoke_device(uuid) from public, anon;
revoke execute on function ingest_notification_with_key(text, text, text, text, timestamptz) from public;
grant execute on function register_device(uuid, text) to authenticated;
grant execute on function revoke_device(uuid) to authenticated;
grant execute on function ingest_notification_with_key(text, text, text, text, timestamptz) to anon, authenticated;
