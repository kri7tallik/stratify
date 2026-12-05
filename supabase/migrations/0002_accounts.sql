-- STRATIFY — accounts, profiles, synced progress, lookup cache.
-- Idempotent: safe to run on every deploy (CI runs every migration file in order).

create extension if not exists citext;

-- 1) Public profiles --------------------------------------------------------------
create table if not exists public.profiles (
  id             uuid primary key references auth.users(id) on delete cascade,
  username       citext not null unique,
  display_name   text,
  avatar_url     text,
  steam_id       text,
  steam_verified boolean not null default false,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  constraint profiles_username_chk check (username ~ '^[A-Za-z0-9_.-]{3,20}$'),
  constraint profiles_steam_chk check (steam_id is null or steam_id ~ '^7656119[0-9]{10}$')
);

alter table public.profiles enable row level security;

drop policy if exists "profiles are public" on public.profiles;
create policy "profiles are public" on public.profiles for select using (true);

drop policy if exists "own profile update" on public.profiles;
create policy "own profile update" on public.profiles for update
  using (auth.uid() = id) with check (auth.uid() = id);

-- users may not mark their own Steam link as verified (only the Steam sign-in function can)
create or replace function public.profiles_guard()
returns trigger language plpgsql as $$
begin
  if coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb->>'role',
              current_setting('request.jwt.claim.role', true)) = 'authenticated' then
    if new.steam_id is distinct from old.steam_id then
      new.steam_verified := false;
    else
      new.steam_verified := old.steam_verified;
    end if;
  end if;
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists profiles_guard on public.profiles;
create trigger profiles_guard before update on public.profiles
  for each row execute function public.profiles_guard();

-- 2) Auto-create a profile for every new auth user ----------------------------------
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  base text;
  candidate text;
  n int := 0;
  -- Steam identity is trusted only from app_metadata, which only the server (service role) can set.
  sid text := nullif(new.raw_app_meta_data->>'steam_id', '');
begin
  if new.email ilike '%@steam.stratify.invalid' and sid is null then
    raise exception 'reserved email domain';
  end if;
  base := regexp_replace(coalesce(new.raw_user_meta_data->>'username', split_part(new.email, '@', 1), 'player'), '[^A-Za-z0-9_.-]', '', 'g');
  if length(base) < 3 then base := 'player' || base; end if;
  base := left(base, 16);
  candidate := base;
  while exists (select 1 from public.profiles where username = candidate::citext) loop
    n := n + 1;
    candidate := base || n::text;
  end loop;

  insert into public.profiles (id, username, display_name, avatar_url, steam_id, steam_verified)
  values (
    new.id,
    candidate,
    coalesce(nullif(new.raw_user_meta_data->>'display_name', ''), candidate),
    nullif(new.raw_user_meta_data->>'avatar_url', ''),
    case when sid ~ '^7656119[0-9]{10}$' then sid end,
    coalesce(sid ~ '^7656119[0-9]{10}$', false)
  );
  insert into public.user_progress (user_id) values (new.id) on conflict do nothing;
  return new;
end $$;

-- 3) Synced progress (learned lineups, favorites) ------------------------------------
create table if not exists public.user_progress (
  user_id          uuid primary key references auth.users(id) on delete cascade,
  learned_grenades jsonb not null default '{}'::jsonb,
  favorites        jsonb not null default '[]'::jsonb,
  updated_at       timestamptz not null default now()
);
alter table public.user_progress enable row level security;

drop policy if exists "own progress read" on public.user_progress;
create policy "own progress read" on public.user_progress for select using (auth.uid() = user_id);
drop policy if exists "own progress insert" on public.user_progress;
create policy "own progress insert" on public.user_progress for insert with check (auth.uid() = user_id);
drop policy if exists "own progress update" on public.user_progress;
create policy "own progress update" on public.user_progress for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- 4) Username availability (callable by anyone, before sign-up) ---------------------
create or replace function public.username_available(name text)
returns boolean language sql stable security definer set search_path = public as $$
  select name ~ '^[A-Za-z0-9_.-]{3,20}$'
     and not exists (select 1 from public.profiles where username = name::citext);
$$;
grant execute on function public.username_available(text) to anon, authenticated;

-- 5) Player lookups: server-side cache + per-user history ----------------------------
create table if not exists public.lookup_cache (
  steam64    text primary key,
  payload    jsonb not null,
  fetched_at timestamptz not null default now()
);
alter table public.lookup_cache enable row level security; -- no policies: service role only

create table if not exists public.lookup_history (
  user_id   uuid not null references auth.users(id) on delete cascade,
  steam64   text not null,
  name      text,
  avatar    text,
  looked_at timestamptz not null default now(),
  primary key (user_id, steam64)
);
alter table public.lookup_history enable row level security;
drop policy if exists "own history read" on public.lookup_history;
create policy "own history read" on public.lookup_history for select using (auth.uid() = user_id);
drop policy if exists "own history write" on public.lookup_history;
create policy "own history write" on public.lookup_history for insert with check (auth.uid() = user_id);
drop policy if exists "own history update" on public.lookup_history;
create policy "own history update" on public.lookup_history for update using (auth.uid() = user_id);
drop policy if exists "own history delete" on public.lookup_history;
create policy "own history delete" on public.lookup_history for delete using (auth.uid() = user_id);
