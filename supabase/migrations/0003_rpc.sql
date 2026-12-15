-- 장부 생성·초대 RPC

create function create_household(p_name text, p_display_name text) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  hid uuid;
begin
  if uid is null then raise exception 'not_authenticated'; end if;

  insert into households (name, created_by) values (p_name, uid) returning id into hid;
  insert into household_members (household_id, user_id, role, display_name)
    values (hid, uid, 'owner', p_display_name);

  insert into categories (household_id, name, type, icon, sort_order)
  select hid, c.name, c.type, c.icon, c.ord
  from (values
    ('식비', 'expense', '🍚', 1), ('카페·간식', 'expense', '☕', 2), ('교통', 'expense', '🚌', 3),
    ('생활·마트', 'expense', '🛒', 4), ('주거·통신', 'expense', '🏠', 5), ('의료·건강', 'expense', '💊', 6),
    ('교육', 'expense', '📚', 7), ('쇼핑', 'expense', '🛍️', 8), ('문화·여가', 'expense', '🎬', 9),
    ('경조사', 'expense', '🎁', 10), ('기타', 'expense', '📦', 11),
    ('급여', 'income', '💰', 1), ('부수입', 'income', '💵', 2), ('기타수입', 'income', '➕', 3)
  ) as c(name, type, icon, ord);

  return hid;
end $$;

create function create_invite(p_household_id uuid) returns text
language plpgsql security definer set search_path = public as $$
declare
  tok text := encode(extensions.gen_random_bytes(24), 'hex');
begin
  if not is_member(p_household_id) then raise exception 'not_member'; end if;
  insert into invites (household_id, token, created_by, expires_at)
    values (p_household_id, tok, auth.uid(), now() + interval '7 days');
  return tok;
end $$;

create function accept_invite(p_token text, p_display_name text) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  inv invites%rowtype;
begin
  if uid is null then raise exception 'not_authenticated'; end if;

  select * into inv from invites where token = p_token for update;
  if not found then raise exception 'invalid_invite'; end if;

  if exists (select 1 from household_members where household_id = inv.household_id and user_id = uid) then
    return inv.household_id;
  end if;

  if inv.used_by is not null or inv.expires_at <= now() then
    raise exception 'invalid_invite';
  end if;

  insert into household_members (household_id, user_id, role, display_name)
    values (inv.household_id, uid, 'member', p_display_name);
  update invites set used_by = uid, used_at = now() where id = inv.id;
  return inv.household_id;
end $$;

-- Postgres는 새 함수 실행 권한을 PUBLIC에 주므로, PUBLIC·anon에서 거두고 로그인 사용자에게만 준다.
revoke execute on function create_household(text, text) from public, anon;
revoke execute on function create_invite(uuid) from public, anon;
revoke execute on function accept_invite(text, text) from public, anon;
revoke execute on function is_member(uuid) from public, anon;
grant execute on function create_household(text, text) to authenticated;
grant execute on function create_invite(uuid) to authenticated;
grant execute on function accept_invite(text, text) to authenticated;
grant execute on function is_member(uuid) to authenticated;
