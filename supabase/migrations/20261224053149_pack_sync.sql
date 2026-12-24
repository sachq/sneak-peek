-- Sneak Peek: tables, image bucket and access rules for pack sync.
-- Applied to the hosted project with `npx supabase db push`.
-- Every rule below lets a signed-in person reach only their own rows and files.

create table if not exists public.packs (
  id uuid primary key,
  owner uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null default '',
  category text not null default '',
  -- [{ id, answer, description, image, source?: { image, area } }]; image is a file name in the bucket
  rounds jsonb not null default '[]'::jsonb,
  -- Milliseconds since 1970, as the app stamps them; the newer copy wins
  updated_at bigint not null,
  -- Set when the pack was deleted on some device
  deleted_at bigint
);

create index if not exists packs_owner on public.packs (owner);

alter table public.packs enable row level security;

drop policy if exists "Own packs" on public.packs;
create policy "Own packs" on public.packs
  for all to authenticated
  using (owner = (select auth.uid()))
  with check (owner = (select auth.uid()));

create table if not exists public.settings (
  owner uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  value jsonb not null,
  updated_at bigint not null
);

alter table public.settings enable row level security;

drop policy if exists "Own settings" on public.settings;
create policy "Own settings" on public.settings
  for all to authenticated
  using (owner = (select auth.uid()))
  with check (owner = (select auth.uid()));

-- Pack images: a private bucket with one folder per person, named by their user id.
insert into storage.buckets (id, name, public)
values ('pack-images', 'pack-images', false)
on conflict (id) do nothing;

drop policy if exists "Own pack images: read" on storage.objects;
create policy "Own pack images: read" on storage.objects
  for select to authenticated
  using (bucket_id = 'pack-images' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "Own pack images: add" on storage.objects;
create policy "Own pack images: add" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'pack-images' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "Own pack images: remove" on storage.objects;
create policy "Own pack images: remove" on storage.objects
  for delete to authenticated
  using (bucket_id = 'pack-images' and (storage.foldername(name))[1] = (select auth.uid())::text);
