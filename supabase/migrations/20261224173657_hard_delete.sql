-- Deleting a pack now removes its row. Its rounds go with it, through the
-- "on delete cascade" on rounds.pack_id. Before this, a deleted pack was kept as
-- an empty row with deleted_at set.

-- Rows already marked as deleted are removed for real.
delete from public.packs where deleted_at is not null;

-- save_pack no longer touches deleted_at.
create or replace function public.save_pack(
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
  insert into public.packs (id, name, category, updated_at)
  values (p_id, p_name, p_category, p_updated_at)
  on conflict (id) do update
    set name = excluded.name,
        category = excluded.category,
        updated_at = excluded.updated_at;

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

-- The app deletes the packs row itself; the access rules allow only the owner to.
drop function public.delete_pack (uuid, bigint);

alter table public.packs drop column deleted_at;
