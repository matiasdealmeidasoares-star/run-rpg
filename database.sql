-- Cole este script no Supabase > SQL Editor > New query > Run.
create table if not exists public.characters (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null unique references auth.users(id) on delete cascade,
 data jsonb not null default '{}'::jsonb,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
alter table public.characters enable row level security;
grant select, insert, update on public.characters to authenticated;
drop policy if exists "read own or master" on public.characters;
create policy "read own or master" on public.characters for select to authenticated
using (auth.uid()=user_id or (auth.jwt()->'app_metadata'->>'role')='master');
drop policy if exists "insert own" on public.characters;
create policy "insert own" on public.characters for insert to authenticated
with check (auth.uid()=user_id);
drop policy if exists "update own or master" on public.characters;
create policy "update own or master" on public.characters for update to authenticated
using (auth.uid()=user_id or (auth.jwt()->'app_metadata'->>'role')='master')
with check (auth.uid()=user_id or (auth.jwt()->'app_metadata'->>'role')='master');
