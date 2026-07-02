-- Enum for shows.watch_status
create type public.watch_status as enum (
  'watching',
  'plan_to_watch',
  'completed',
  'dropped'
);

-- shows: one row per show in the library (the TMDB snapshot)
create table public.shows (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  tmdb_id integer not null,
  name text not null,
  overview text,
  poster_path text,
  backdrop_path text,
  status text,
  first_air_date date,
  genres text[] not null default '{}',
  watch_status public.watch_status not null default 'plan_to_watch',
  added_at timestamptz not null default now(),
  last_refreshed_at timestamptz not null default now(),
  unique (user_id, tmdb_id)
);

-- episodes: snapshotted episode list per show
create table public.episodes (
  id uuid primary key default gen_random_uuid(),
  show_id uuid not null references public.shows (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  tmdb_episode_id integer not null,
  season_number integer not null,
  episode_number integer not null,
  name text,
  overview text,
  air_date date,
  still_path text,
  runtime integer,
  unique (show_id, season_number, episode_number)
);

create index episodes_show_id_idx on public.episodes (show_id);

-- watched_episodes: tracking state (one row = one watched episode)
create table public.watched_episodes (
  episode_id uuid not null references public.episodes (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  watched_at timestamptz not null default now(),
  primary key (user_id, episode_id)
);

-- RLS: every table is scoped to its own user, full defense in depth.
alter table public.shows enable row level security;
alter table public.episodes enable row level security;
alter table public.watched_episodes enable row level security;

create policy "shows_all_own" on public.shows
  for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy "episodes_all_own" on public.episodes
  for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy "watched_episodes_all_own" on public.watched_episodes
  for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- No anonymous access anywhere; only signed-in users touch this data.
revoke all on public.shows from anon;
revoke all on public.episodes from anon;
revoke all on public.watched_episodes from anon;

grant select, insert, update, delete on public.shows to authenticated;
grant select, insert, update, delete on public.episodes to authenticated;
grant select, insert, delete on public.watched_episodes to authenticated;

-- Guard: a watched_episodes row must reference an episode owned by the same
-- user. RLS on watched_episodes alone doesn't stop this — a foreign key
-- reference doesn't require RLS visibility of the referenced row, so without
-- this trigger one user could mark another user's episode watched by UUID.
create or replace function public.check_watched_episode_ownership()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.episodes e
    where e.id = new.episode_id and e.user_id = new.user_id
  ) then
    raise exception 'episode does not belong to this user';
  end if;
  return new;
end;
$$;

create trigger watched_episodes_ownership_check
  before insert or update on public.watched_episodes
  for each row
  execute function public.check_watched_episode_ownership();

-- Progress = watched vs total episodes per show, excluding season 0 specials.
create view public.show_progress
with (security_invoker = true) as
select
  s.id as show_id,
  s.user_id,
  count(e.id) filter (where e.season_number <> 0) as total_episodes,
  count(we.episode_id) filter (where e.season_number <> 0) as watched_episodes
from public.shows s
left join public.episodes e on e.show_id = s.id
left join public.watched_episodes we
  on we.episode_id = e.id and we.user_id = s.user_id
group by s.id, s.user_id;

revoke all on public.show_progress from anon;
grant select on public.show_progress to authenticated;

-- Atomically snapshots a show and its full episode list. If any insert
-- fails (e.g. duplicate tmdb_id), the whole call rolls back — never a
-- half-added show.
create or replace function public.add_show_with_episodes(
  p_tmdb_id integer,
  p_name text,
  p_overview text,
  p_poster_path text,
  p_backdrop_path text,
  p_status text,
  p_first_air_date date,
  p_genres text[],
  p_episodes jsonb
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_show_id uuid;
begin
  insert into public.shows (
    tmdb_id, name, overview, poster_path, backdrop_path,
    status, first_air_date, genres
  )
  values (
    p_tmdb_id, p_name, p_overview, p_poster_path, p_backdrop_path,
    p_status, p_first_air_date, p_genres
  )
  returning id into v_show_id;

  insert into public.episodes (
    show_id, tmdb_episode_id, season_number, episode_number,
    name, overview, air_date, still_path, runtime
  )
  select
    v_show_id,
    (e ->> 'tmdb_episode_id')::integer,
    (e ->> 'season_number')::integer,
    (e ->> 'episode_number')::integer,
    e ->> 'name',
    e ->> 'overview',
    (e ->> 'air_date')::date,
    e ->> 'still_path',
    (e ->> 'runtime')::integer
  from jsonb_array_elements(p_episodes) as e;

  return v_show_id;
end;
$$;

revoke execute on function public.add_show_with_episodes from public;
grant execute on function public.add_show_with_episodes to authenticated;

-- Earliest aired, unwatched, non-special episode for a show.
create or replace function public.next_unseen_episode(p_show_id uuid)
returns setof public.episodes
language sql
security invoker
set search_path = ''
stable
as $$
  select e.*
  from public.episodes e
  where e.show_id = p_show_id
    and e.season_number <> 0
    and e.air_date is not null
    and e.air_date <= current_date
    and not exists (
      select 1 from public.watched_episodes we
      where we.episode_id = e.id
    )
  order by e.season_number, e.episode_number
  limit 1;
$$;

revoke execute on function public.next_unseen_episode from public;
grant execute on function public.next_unseen_episode to authenticated;
