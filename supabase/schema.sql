-- Run in Supabase SQL editor
create table profiles (
  id uuid primary key references auth.users on delete cascade,
  full_name text,
  email text,
  role text not null default 'employee' check (role in ('employee','manager'))
);

create table checkins (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id) on delete cascade,
  month date not null,                       -- first day of month, e.g. 2026-12-01
  accomplishments text not null,
  challenges text,
  next_goals text,
  rating int not null check (rating between 1 and 5),
  ai_summary text,
  created_at timestamptz default now(),
  unique (user_id, month)
);

create or replace function is_manager() returns boolean
language sql security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and role = 'manager');
$$;

create or replace function handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, email, full_name)
  values (new.id, new.email, split_part(new.email, '@', 1));
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function handle_new_user();

alter table profiles enable row level security;
alter table checkins enable row level security;

create policy "read own or manager" on profiles for select using (id = auth.uid() or is_manager());
create policy "update own name" on profiles for update using (id = auth.uid())
  with check (id = auth.uid() and role = (select role from profiles where id = auth.uid()));

create policy "read own or manager" on checkins for select using (user_id = auth.uid() or is_manager());
create policy "insert own" on checkins for insert with check (user_id = auth.uid());
create policy "update own" on checkins for update using (user_id = auth.uid());

-- Make someone a manager:
-- update profiles set role = 'manager' where email = 'boss@company.com';
