-- Rounds become their own table: one pack has many rounds.
-- Before this, a pack's rounds were a JSON list in packs.rounds.

create table public.rounds (
  id uuid primary key,
  pack_id uuid not null references public.packs (id) on delete cascade,
  owner uuid not null default auth.uid() references auth.users (id) on delete cascade,
  -- Place in the pack, from 0
  position integer not null check (position >= 0),
  answer text not null default '',
  description text not null default '',
  -- File name of the square picture in the pack-images bucket (its SHA-256)
  image text not null check (image ~ '^[0-9a-f]{64}$'),
  -- The uncropped picture and the square cut from it; both set or both empty
  source_image text check (source_image ~ '^[0-9a-f]{64}$'),
  source_area jsonb,
  check ((source_image is null) = (source_area is null)),
  unique (pack_id, position)
);

create index rounds_owner on public.rounds (owner);

alter table public.rounds enable row level security;

create policy "Own rounds" on public.rounds
  for all to authenticated
  using (owner = (select auth.uid()))
  with check (owner = (select auth.uid()));

-- Carry over any rounds already stored in the old column.
insert into public.rounds (id, pack_id, owner, position, answer, description, image, source_image, source_area)
select
  (item ->> 'id')::uuid,
  packs.id,
  packs.owner,
  place - 1,
  coalesce(item ->> 'answer', ''),
  coalesce(item ->> 'description', ''),
  item ->> 'image',
  item -> 'source' ->> 'image',
  item -> 'source' -> 'area'
from public.packs, jsonb_array_elements(packs.rounds) with ordinality as list (item, place)
where packs.deleted_at is null;

alter table public.packs drop column rounds;

-- Saves a pack and all of its rounds in one step, so a pack is never left half-written.
-- Runs with the caller's own rights: the access rules above still decide what it may touch.
create function public.save_pack(
  p_id uuid,
  p_name text,
  p_category text,
  p_updated_at bigint,
  p_rounds jsonb
) returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  insert into public.packs (id, name, category, updated_at, deleted_at)
  values (p_id, p_name, p_category, p_updated_at, null)
  on conflict (id) do update
    set name = excluded.name,
        category = excluded.category,
        updated_at = excluded.updated_at,
        deleted_at = null;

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

-- Marks a pack as deleted and removes its rounds, in one step.
create function public.delete_pack(p_id uuid, p_at bigint) returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  update public.packs
    set name = '', category = '', updated_at = p_at, deleted_at = p_at
    where id = p_id;
  delete from public.rounds where pack_id = p_id;
end;
$$;

revoke execute on function public.save_pack (uuid, text, text, bigint, jsonb) from public, anon;
revoke execute on function public.delete_pack (uuid, bigint) from public, anon;
grant execute on function public.save_pack (uuid, text, text, bigint, jsonb) to authenticated;
grant execute on function public.delete_pack (uuid, bigint) to authenticated;
