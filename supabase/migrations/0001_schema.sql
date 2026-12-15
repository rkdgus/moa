-- moa 가계부: 기본 스키마

create table households (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) > 0),
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now()
);

create table household_members (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('owner', 'member')),
  display_name text not null check (length(trim(display_name)) > 0),
  created_at timestamptz not null default now(),
  unique (household_id, user_id)
);
create index household_members_user_idx on household_members(user_id);

create table invites (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households(id) on delete cascade,
  token text not null unique,
  created_by uuid not null references auth.users(id),
  expires_at timestamptz not null,
  used_by uuid references auth.users(id),
  used_at timestamptz,
  created_at timestamptz not null default now()
);

create table categories (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households(id) on delete cascade,
  name text not null check (length(trim(name)) > 0),
  type text not null check (type in ('income', 'expense')),
  icon text,
  color text,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  unique (household_id, type, name)
);

create table transactions (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households(id) on delete cascade,
  occurred_at timestamptz not null,
  amount bigint not null check (amount > 0),
  type text not null check (type in ('income', 'expense')),
  category_id uuid references categories(id) on delete set null,
  memo text,
  merchant text,
  author_id uuid references auth.users(id) on delete set null,
  source text not null default 'manual' check (source in ('manual', 'notification', 'excel')),
  status text not null default 'confirmed' check (status in ('pending', 'confirmed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index transactions_household_time_idx on transactions(household_id, occurred_at desc);

create function set_updated_at() returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;
create trigger transactions_updated_at before update on transactions
  for each row execute function set_updated_at();

create table budgets (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households(id) on delete cascade,
  year_month text not null check (year_month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  category_id uuid not null references categories(id) on delete cascade,
  amount bigint not null check (amount >= 0),
  created_at timestamptz not null default now(),
  unique (household_id, year_month, category_id)
);
