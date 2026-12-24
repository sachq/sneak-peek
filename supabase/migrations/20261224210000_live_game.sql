-- Where the game being played has got to, so the Answers page on the host's other
-- devices can follow it. One row per person, overwritten as the game moves on.
-- It holds no answers, tiles or scores: only which pack, the playing order and the
-- position in it.

create table if not exists public.live_games (
  owner uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  -- Null when no game is being played
  pack_id uuid,
  -- The pack's updated_at on the device playing it
  pack_updated_at bigint,
  -- Each entry points at one of the pack's images, by its position in the pack
  play_order integer[],
  -- Position in play_order of the image now in play
  round_index integer,
  finished boolean not null default false,
  -- Milliseconds since 1970, as the app stamps them
  updated_at bigint not null
);

alter table public.live_games enable row level security;

drop policy if exists "Own live game" on public.live_games;
create policy "Own live game" on public.live_games
  for all to authenticated
  using (owner = (select auth.uid()))
  with check (owner = (select auth.uid()));

-- Let signed-in devices be told when their own row changes.
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'live_games'
  ) then
    alter publication supabase_realtime add table public.live_games;
  end if;
end $$;
