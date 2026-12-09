-- First admin (owner account "123"). Runs only while there are no admins at all,
-- so removing/adding admins later in the panel is never overridden.
insert into public.admins (user_id)
select u.id from auth.users u
where u.id = 'b28c20a6-d62b-4017-bd98-c109fd3f9197'
  and not exists (select 1 from public.admins)
on conflict do nothing;
