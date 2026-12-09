-- STRATIFY — admin panel: admins, editable lineups & sources, image storage, audit log.
-- Idempotent: CI runs every migration file on each deploy.
--
-- Security model
--   * Everything is protected by Row Level Security in the database — the admin UI is only a client.
--   * Writes require is_admin_mfa(): the user is in public.admins AND the session passed TOTP 2FA (aal2).
--   * Every field is validated server-side (check constraints + validate trigger): https-only URLs,
--     YouTube-only video links, known maps / callout ids format, size limits.
--   * Every admin write is recorded in public.admin_audit by a trigger.

-- 1) Admins ------------------------------------------------------------------------------
create table if not exists public.admins (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  added_by   uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
alter table public.admins enable row level security;

create or replace function public.is_admin(uid uuid default auth.uid())
returns boolean language sql stable security definer set search_path = public as $$
  select uid is not null and exists (select 1 from public.admins a where a.user_id = uid);
$$;

-- Admin AND the current session is verified with a second factor (TOTP).
create or replace function public.is_admin_mfa()
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_admin(auth.uid()) and coalesce(auth.jwt()->>'aal', '') = 'aal2';
$$;

revoke all on function public.is_admin(uuid) from public;
grant execute on function public.is_admin(uuid) to anon, authenticated;
revoke all on function public.is_admin_mfa() from public;
grant execute on function public.is_admin_mfa() to anon, authenticated;

drop policy if exists "admins read" on public.admins;
create policy "admins read" on public.admins for select using (public.is_admin());
drop policy if exists "admins add" on public.admins;
create policy "admins add" on public.admins for insert with check (public.is_admin_mfa());
drop policy if exists "admins remove" on public.admins;
create policy "admins remove" on public.admins for delete using (public.is_admin_mfa());

-- Never allow removing the last admin (prevents lock-out).
create or replace function public.admins_keep_one()
returns trigger language plpgsql as $$
begin
  if (select count(*) from public.admins) <= 1 then
    raise exception 'cannot remove the last admin';
  end if;
  return old;
end $$;
drop trigger if exists admins_keep_one on public.admins;
create trigger admins_keep_one before delete on public.admins for each row execute function public.admins_keep_one();

-- Admin list with names (admins only).
create or replace function public.admin_list()
returns table (user_id uuid, username text, display_name text, avatar_url text, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select a.user_id, p.username::text, p.display_name, p.avatar_url, a.created_at
  from public.admins a left join public.profiles p on p.id = a.user_id
  where public.is_admin()
  order by a.created_at;
$$;
grant execute on function public.admin_list() to authenticated;

-- Grant admin by username (admins with 2FA only).
create or replace function public.admin_grant(name text)
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid;
begin
  if not public.is_admin_mfa() then raise exception 'forbidden'; end if;
  select id into uid from public.profiles where username = name::citext;
  if uid is null then raise exception 'user not found'; end if;
  insert into public.admins (user_id, added_by) values (uid, auth.uid()) on conflict do nothing;
end $$;
revoke all on function public.admin_grant(text) from public;
grant execute on function public.admin_grant(text) to authenticated;

-- 2) Sources: admins can edit; translations for descriptions --------------------------------
alter table public.sources add column if not exists description_ru text;
alter table public.sources add column if not exists description_uk text;
alter table public.sources add column if not exists updated_at timestamptz not null default now();
alter table public.sources drop constraint if exists sources_id_chk;
alter table public.sources add constraint sources_id_chk check (id ~ '^[a-z0-9][a-z0-9-]{1,63}$');
alter table public.sources drop constraint if exists sources_url_chk;
alter table public.sources add constraint sources_url_chk check (url = '' or (url ~ '^https://[^\s"''<>]+$' and length(url) <= 500));
alter table public.sources drop constraint if exists sources_len_chk;
alter table public.sources add constraint sources_len_chk check (
  length(name) between 1 and 160 and coalesce(length(author), 0) <= 120 and coalesce(length(publisher), 0) <= 120
  and coalesce(length(description), 0) <= 600 and coalesce(length(description_ru), 0) <= 600 and coalesce(length(description_uk), 0) <= 600);

drop policy if exists "sources admin insert" on public.sources;
create policy "sources admin insert" on public.sources for insert with check (public.is_admin_mfa());
drop policy if exists "sources admin update" on public.sources;
create policy "sources admin update" on public.sources for update using (public.is_admin_mfa()) with check (public.is_admin_mfa());
drop policy if exists "sources admin delete" on public.sources;
create policy "sources admin delete" on public.sources for delete using (public.is_admin_mfa());

-- 3) Grenade lineups ---------------------------------------------------------------------
create table if not exists public.grenades (
  id          text primary key,
  map         text not null,
  side        text not null,
  type        text not null,
  from_id     text not null,
  to_id       text not null,
  throw_type  text not null default 'unknown',
  difficulty  text not null default 'medium',
  tags        text[] not null default '{}',
  video_url   text,
  images      jsonb not null default '[]'::jsonb,
  -- texts per language: {"en": {title, position, aim, purpose, instructions[], note?}, "ru": {...}, "uk": {...}}
  content     jsonb not null,
  -- provenance: {sourceId, url?, author?, status, checkedAt, note?}
  meta        jsonb not null,
  published   boolean not null default true,
  deleted_at  timestamptz,
  sort        int not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  created_by  uuid references auth.users(id) on delete set null,
  updated_by  uuid references auth.users(id) on delete set null,
  constraint grenades_id_chk     check (id ~ '^[a-z0-9][a-z0-9-]{2,63}$'),
  constraint grenades_map_chk    check (map in ('mirage','inferno','dust2','ancient','anubis','nuke','overpass','train','cache','vertigo')),
  constraint grenades_side_chk   check (side in ('T','CT')),
  constraint grenades_type_chk   check (type in ('smoke','flash','molotov','he')),
  constraint grenades_callout_chk check (from_id ~ '^[a-z0-9_-]{1,32}$' and to_id ~ '^[a-z0-9_-]{1,32}$'),
  constraint grenades_throw_chk  check (throw_type in ('left-click','right-click','jump-throw','run-jump-throw','run-throw','both-click','walk-throw','crouch-throw','unknown')),
  constraint grenades_diff_chk   check (difficulty in ('easy','medium','hard')),
  constraint grenades_tags_chk   check (cardinality(tags) <= 12),
  constraint grenades_video_chk  check (video_url is null or video_url ~ '^https://(www\.)?(youtube\.com/watch\?v=|youtu\.be/)[A-Za-z0-9_-]{11}([&?#][A-Za-z0-9_=&%.-]*)?$')
);
create index if not exists grenades_map_idx on public.grenades (map) where deleted_at is null;
alter table public.grenades enable row level security;

drop policy if exists "grenades public read" on public.grenades;
create policy "grenades public read" on public.grenades for select using ((published and deleted_at is null) or public.is_admin());
drop policy if exists "grenades admin insert" on public.grenades;
create policy "grenades admin insert" on public.grenades for insert with check (public.is_admin_mfa());
drop policy if exists "grenades admin update" on public.grenades;
create policy "grenades admin update" on public.grenades for update using (public.is_admin_mfa()) with check (public.is_admin_mfa());
drop policy if exists "grenades admin delete" on public.grenades;
create policy "grenades admin delete" on public.grenades for delete using (public.is_admin_mfa());

-- Deep validation of the JSON parts (runs for everyone, including seeds).
create or replace function public.chk_text(v jsonb, maxlen int, required boolean)
returns boolean language sql immutable as $$
  select case
    when v is null or v = 'null'::jsonb then not required
    when jsonb_typeof(v) <> 'string' then false
    else (not required or length(trim(v #>> '{}')) > 0) and length(v #>> '{}') <= maxlen
  end;
$$;

create or replace function public.chk_lang_block(b jsonb, required boolean)
returns boolean language plpgsql immutable as $$
declare s jsonb;
begin
  if b is null then return not required; end if;
  if jsonb_typeof(b) <> 'object' then return false; end if;
  if not (public.chk_text(b->'title', 140, required) and public.chk_text(b->'position', 400, required)
      and public.chk_text(b->'aim', 400, required) and public.chk_text(b->'purpose', 600, required)
      and public.chk_text(b->'note', 600, false)) then
    return false;
  end if;
  if b ? 'instructions' then
    if jsonb_typeof(b->'instructions') <> 'array' or jsonb_array_length(b->'instructions') > 12 then return false; end if;
    for s in select * from jsonb_array_elements(b->'instructions') loop
      if not public.chk_text(s, 400, true) then return false; end if;
    end loop;
  elsif required then
    return false;
  end if;
  return true;
end $$;

create or replace function public.grenades_validate()
returns trigger language plpgsql set search_path = public as $$
declare img jsonb; m jsonb := new.meta;
begin
  if jsonb_typeof(new.content) <> 'object' or not public.chk_lang_block(new.content->'en', true)
     or not public.chk_lang_block(new.content->'ru', false) or not public.chk_lang_block(new.content->'uk', false) then
    raise exception 'invalid content (texts missing or too long)';
  end if;
  if (select count(*) from jsonb_object_keys(new.content) k where k not in ('en','ru','uk')) > 0 then
    raise exception 'invalid content language';
  end if;
  if jsonb_typeof(new.images) <> 'array' or jsonb_array_length(new.images) > 8 then raise exception 'invalid images'; end if;
  for img in select * from jsonb_array_elements(new.images) loop
    if jsonb_typeof(img) <> 'object'
       or not coalesce((img->>'src') ~ '^https://[^\s"''<>]+$' and length(img->>'src') <= 600, false)
       or coalesce(img->>'kind', '') not in ('position','aim','result')
       or not public.chk_text(img->'credit', 80, false) then
      raise exception 'invalid image entry';
    end if;
  end loop;
  if jsonb_typeof(m) <> 'object' or coalesce(m->>'status', '') not in ('verified','partial','unverified')
     or coalesce(m->>'checkedAt', '') !~ '^\d{4}-\d{2}-\d{2}$'
     or not exists (select 1 from public.sources s where s.id = m->>'sourceId')
     or (m ? 'url' and m->>'url' is not null and m->>'url' !~ '^https://[^\s"''<>]+$')
     or not public.chk_text(m->'author', 120, false) or not public.chk_text(m->'note', 600, false) then
    raise exception 'invalid meta (source must exist, https links only, date YYYY-MM-DD)';
  end if;
  if exists (select 1 from unnest(new.tags) t where t !~ '^[a-z0-9 -]{1,32}$') then raise exception 'invalid tag'; end if;
  new.updated_at := now();
  if tg_op = 'INSERT' then
    new.created_by := coalesce(new.created_by, auth.uid());
  end if;
  new.updated_by := coalesce(auth.uid(), new.updated_by);
  return new;
end $$;

drop trigger if exists grenades_validate on public.grenades;
create trigger grenades_validate before insert or update on public.grenades
  for each row execute function public.grenades_validate();

-- 4) Audit log -------------------------------------------------------------------------
create table if not exists public.admin_audit (
  id        bigint generated always as identity primary key,
  at        timestamptz not null default now(),
  actor     uuid,
  action    text not null,
  entity    text not null,
  entity_id text,
  before    jsonb,
  after     jsonb
);
create index if not exists admin_audit_at_idx on public.admin_audit (at desc);
alter table public.admin_audit enable row level security;
drop policy if exists "audit read" on public.admin_audit;
create policy "audit read" on public.admin_audit for select using (public.is_admin());

create or replace function public.audit_row()
returns trigger language plpgsql security definer set search_path = public as $$
declare key text; row jsonb;
begin
  if auth.uid() is null then return coalesce(new, old); end if; -- seeds / migrations
  row := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
  key := coalesce(row->>'id', row->>'user_id');
  insert into public.admin_audit (actor, action, entity, entity_id, before, after)
  values (auth.uid(), lower(tg_op), tg_table_name, key,
          case when tg_op <> 'INSERT' then to_jsonb(old) end,
          case when tg_op <> 'DELETE' then to_jsonb(new) end);
  return coalesce(new, old);
end $$;

drop trigger if exists audit_grenades on public.grenades;
create trigger audit_grenades after insert or update or delete on public.grenades for each row execute function public.audit_row();
drop trigger if exists audit_sources on public.sources;
create trigger audit_sources after insert or update or delete on public.sources for each row execute function public.audit_row();
drop trigger if exists audit_admins on public.admins;
create trigger audit_admins after insert or delete on public.admins for each row execute function public.audit_row();

-- 5) Image storage for lineup screenshots -----------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('lineups', 'lineups', true, 5242880, array['image/jpeg','image/png','image/webp','image/gif'])
on conflict (id) do update set public = true, file_size_limit = 5242880,
  allowed_mime_types = array['image/jpeg','image/png','image/webp','image/gif'];

drop policy if exists "lineups admin upload" on storage.objects;
create policy "lineups admin upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'lineups' and public.is_admin_mfa());
drop policy if exists "lineups admin update" on storage.objects;
create policy "lineups admin update" on storage.objects for update to authenticated
  using (bucket_id = 'lineups' and public.is_admin_mfa());
drop policy if exists "lineups admin delete" on storage.objects;
create policy "lineups admin delete" on storage.objects for delete to authenticated
  using (bucket_id = 'lineups' and public.is_admin_mfa());

-- 6) Hardening of existing tables -------------------------------------------------------
-- Old generic catalog is no longer used by the site: make it read-only and empty-safe.
-- (kept for backwards compatibility; no write policies exist)

-- Size limits on per-user data to prevent abuse.
alter table public.user_progress drop constraint if exists user_progress_size_chk;
alter table public.user_progress add constraint user_progress_size_chk
  check (pg_column_size(learned_grenades) < 65536 and pg_column_size(favorites) < 65536
         and jsonb_typeof(learned_grenades) = 'object' and jsonb_typeof(favorites) = 'array');
alter table public.lookup_history drop constraint if exists lookup_history_chk;
alter table public.lookup_history add constraint lookup_history_chk
  check (steam64 ~ '^7656119[0-9]{10}$' and coalesce(length(name), 0) <= 64
         and (avatar is null or (avatar ~ '^https://' and length(avatar) <= 300)));
alter table public.profiles drop constraint if exists profiles_len_chk;
alter table public.profiles add constraint profiles_len_chk
  check (coalesce(length(display_name), 0) <= 40 and (avatar_url is null or (avatar_url ~ '^https://' and length(avatar_url) <= 400)));

-- Usernames can't be changed by users (prevents impersonation by renaming).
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
    new.username := old.username;
    new.id := old.id;
    new.created_at := old.created_at;
  end if;
  new.updated_at := now();
  return new;
end $$;

-- Keep the per-user lookup history short (last 50 entries).
create or replace function public.lookup_history_trim()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  delete from public.lookup_history h
  where h.user_id = new.user_id
    and h.steam64 not in (select steam64 from public.lookup_history where user_id = new.user_id order by looked_at desc limit 50);
  return null;
end $$;
drop trigger if exists lookup_history_trim on public.lookup_history;
create trigger lookup_history_trim after insert on public.lookup_history for each row execute function public.lookup_history_trim();
