-- Run once in the Supabase SQL editor. Add allowed addresses separately as
-- described in SETUP.md; never put real addresses in this file.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table private.tracker_editors (
  email text primary key check (email = lower(email))
);
revoke all on private.tracker_editors from public, anon, authenticated;

create table public.tracker_document (
  id integer primary key check (id = 1),
  data jsonb not null check (jsonb_typeof(data) = 'object'),
  revision integer not null check (revision >= 1)
);
alter table public.tracker_document enable row level security;
revoke all on public.tracker_document from public, anon, authenticated;
grant select on public.tracker_document to anon, authenticated;
create policy "Public can read the tracker" on public.tracker_document
  for select to anon, authenticated using (true);

create function public.is_tracker_editor()
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from auth.users u
    join private.tracker_editors e on e.email = lower(u.email)
    where u.id = auth.uid() and u.email_confirmed_at is not null
  );
$$;
revoke all on function public.is_tracker_editor() from public, anon;
grant execute on function public.is_tracker_editor() to authenticated;

create function public.save_tracker(expected_revision integer, new_data jsonb)
returns table(data jsonb, revision integer)
language plpgsql security definer
set search_path = ''
as $$
begin
  if not public.is_tracker_editor() then
    raise exception 'This account is not an approved tracker editor' using errcode = '42501';
  end if;
  if new_data is null or jsonb_typeof(new_data) <> 'object' then
    raise exception 'Invalid tracker data' using errcode = '22023';
  end if;
  if expected_revision is null then
    return query
      insert into public.tracker_document as d (id, data, revision)
      values (1, new_data, 1)
      on conflict (id) do nothing
      returning d.data, d.revision;
  else
    return query
      update public.tracker_document as d
      set data = new_data, revision = d.revision + 1
      where d.id = 1 and d.revision = expected_revision
      returning d.data, d.revision;
  end if;
end;
$$;
revoke all on function public.save_tracker(integer, jsonb) from public, anon;
grant execute on function public.save_tracker(integer, jsonb) to authenticated;
