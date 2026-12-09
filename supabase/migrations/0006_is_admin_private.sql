-- is_admin(uid) answers only about yourself (or for an admin asking) — no probing other accounts.
create or replace function public.is_admin(uid uuid default auth.uid())
returns boolean language sql stable security definer set search_path = public as $$
  select uid is not null
     and (uid = auth.uid() or exists (select 1 from public.admins c where c.user_id = auth.uid()))
     and exists (select 1 from public.admins a where a.user_id = uid);
$$;
