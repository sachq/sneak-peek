-- The gallery lists the caller's own public packs too, so a host can see what they
-- are sharing. The app marks those as theirs by the owner column.
create or replace function public.public_packs()
returns table (id uuid, owner uuid, name text, category text, image_count bigint, updated_at bigint)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, p.owner, p.name, p.category, count(r.id), p.updated_at
  from public.packs p
  join public.rounds r on r.pack_id = p.id
  where p.is_public
  group by p.id
  order by p.updated_at desc
  limit 200;
$$;
