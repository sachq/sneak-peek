-- Public packs. A host may mark a pack as public; other signed-in hosts can then see
-- it in the gallery and copy it into their own packs.
--
-- The tables keep their rule that only the owner reads a row. Other people reach a
-- public pack only through the functions below, which hand out exactly what the
-- gallery shows and what a copy needs.

alter table public.packs add column is_public boolean not null default false;

create index packs_public on public.packs (updated_at desc) where is_public;

-- save_pack takes the flag. Left out, as a build from before this change does, a new
-- pack is private and an existing pack keeps what it had.
drop function public.save_pack (uuid, text, text, bigint, jsonb);

create function public.save_pack(
  p_id uuid,
  p_name text,
  p_category text,
  p_updated_at bigint,
  p_rounds jsonb,
  p_is_public boolean default null
) returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  insert into public.packs (id, name, category, updated_at, is_public)
  values (p_id, p_name, p_category, p_updated_at, coalesce(p_is_public, false))
  on conflict (id) do update
    set name = excluded.name,
        category = excluded.category,
        updated_at = excluded.updated_at,
        is_public = coalesce(p_is_public, public.packs.is_public);

  delete from public.rounds where pack_id = p_id;

  insert into public.rounds (id, pack_id, position, answer, description, image, source_image, source_area)
  select
    (item ->> 'id')::uuid,
    p_id,
    place - 1,
    coalesce(item ->> 'answer', ''),
    coalesce(item ->> 'description', ''),
    item ->> 'image',
    item -> 'source' ->> 'image',
    item -> 'source' -> 'area'
  from jsonb_array_elements(p_rounds) with ordinality as list (item, place);
end;
$$;

revoke execute on function public.save_pack (uuid, text, text, bigint, jsonb, boolean) from public, anon;
grant execute on function public.save_pack (uuid, text, text, bigint, jsonb, boolean) to authenticated;

-- The gallery: other people's public packs that have at least one image, newest first.
-- No pictures or answers, so looking through it gives nothing away.
create function public.public_packs()
returns table (id uuid, owner uuid, name text, category text, image_count bigint, updated_at bigint)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, p.owner, p.name, p.category, count(r.id), p.updated_at
  from public.packs p
  join public.rounds r on r.pack_id = p.id
  where p.is_public and p.owner <> (select auth.uid())
  group by p.id
  order by p.updated_at desc
  limit 200;
$$;

-- One public pack in full, for copying it: its rows of the rounds table, in order.
create function public.public_pack(p_id uuid)
returns table (
  id uuid,
  owner uuid,
  "position" integer,
  answer text,
  description text,
  image text,
  source_image text,
  source_area jsonb
)
language sql
stable
security definer
set search_path = ''
as $$
  select r.id, p.owner, r.position, r.answer, r.description, r.image, r.source_image, r.source_area
  from public.rounds r
  join public.packs p on p.id = r.pack_id
  where p.id = p_id and p.is_public
  order by r.position;
$$;

-- Whether a picture file belongs to a public pack of the person whose folder it is in.
create function public.is_public_picture(p_owner text, p_hash text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.rounds r
    join public.packs p on p.id = r.pack_id
    where p.is_public
      and p.owner::text = p_owner
      and (r.image = p_hash or r.source_image = p_hash)
  );
$$;

revoke execute on function public.public_packs () from public, anon;
revoke execute on function public.public_pack (uuid) from public, anon;
revoke execute on function public.is_public_picture (text, text) from public, anon;
grant execute on function public.public_packs () to authenticated;
grant execute on function public.public_pack (uuid) to authenticated;
grant execute on function public.is_public_picture (text, text) to authenticated;

-- A signed-in person may download a picture of a public pack, and only that.
create policy "Public pack images: read" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'pack-images'
    and public.is_public_picture((storage.foldername(name))[1], storage.filename(name))
  );
