-- 장부 멤버만 접근 가능

create function is_member(hid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from household_members where household_id = hid and user_id = auth.uid()
  )
$$;

alter table households enable row level security;
alter table household_members enable row level security;
alter table invites enable row level security;
alter table categories enable row level security;
alter table transactions enable row level security;
alter table budgets enable row level security;

-- 장부·멤버: 조회만 (생성·합류는 RPC로)
create policy households_select on households for select using (is_member(id));
create policy members_select on household_members for select using (is_member(household_id));
create policy members_update_self on household_members for update
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- invites: 정책 없음 → 직접 접근 불가 (RPC로만)

create policy categories_all on categories for all
  using (is_member(household_id)) with check (is_member(household_id));
create policy transactions_all on transactions for all
  using (is_member(household_id)) with check (is_member(household_id));
create policy budgets_all on budgets for all
  using (is_member(household_id)) with check (is_member(household_id));

-- 카테고리·예산이 같은 장부에 속하는지 확인
create function check_same_household() returns trigger language plpgsql as $$
begin
  if new.category_id is not null and not exists (
    select 1 from categories c where c.id = new.category_id and c.household_id = new.household_id
  ) then
    raise exception 'category_household_mismatch';
  end if;
  return new;
end $$;
create trigger transactions_same_household before insert or update on transactions
  for each row execute function check_same_household();
create trigger budgets_same_household before insert or update on budgets
  for each row execute function check_same_household();
