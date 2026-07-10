-- supabase/migrations/20260710000000_add_vote_average_to_shows_and_episodes.sql

alter table public.shows
  add column vote_average numeric,
  add column vote_count integer;

alter table public.episodes
  add column vote_average numeric,
  add column vote_count integer;

-- add_show_with_episodes gains two new params (p_vote_average, p_vote_count)
-- and stores vote_average/vote_count on both the show and each episode.
-- The old signature must be dropped first: `create or replace function`
-- does not replace a function whose parameter list differs, it creates a
-- separate overload, which would leave the old signature callable (and
-- ambiguous) alongside the new one.
drop function if exists public.add_show_with_episodes(
  integer, text, text, text, text, text, date, text[], jsonb
);

create function public.add_show_with_episodes(
  p_tmdb_id integer,
  p_name text,
  p_overview text,
  p_poster_path text,
  p_backdrop_path text,
  p_status text,
  p_first_air_date date,
  p_genres text[],
  p_vote_average numeric,
  p_vote_count integer,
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
    status, first_air_date, genres, vote_average, vote_count
  )
  values (
    p_tmdb_id, p_name, p_overview, p_poster_path, p_backdrop_path,
    p_status, p_first_air_date, p_genres, p_vote_average, p_vote_count
  )
  returning id into v_show_id;

  insert into public.episodes (
    show_id, tmdb_episode_id, season_number, episode_number,
    name, overview, air_date, still_path, runtime, vote_average, vote_count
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
    (e ->> 'runtime')::integer,
    (e ->> 'vote_average')::numeric,
    (e ->> 'vote_count')::integer
  from jsonb_array_elements(p_episodes) as e;

  return v_show_id;
end;
$$;

revoke execute on function public.add_show_with_episodes from public;
grant execute on function public.add_show_with_episodes to authenticated;

-- refresh_show_with_episodes: same treatment.
drop function if exists public.refresh_show_with_episodes(
  uuid, text, text, text, text, text, date, text[], jsonb
);

create function public.refresh_show_with_episodes(
  p_show_id uuid,
  p_name text,
  p_overview text,
  p_poster_path text,
  p_backdrop_path text,
  p_status text,
  p_first_air_date date,
  p_genres text[],
  p_vote_average numeric,
  p_vote_count integer,
  p_episodes jsonb
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
begin
  update public.shows
  set name = p_name,
      overview = p_overview,
      poster_path = p_poster_path,
      backdrop_path = p_backdrop_path,
      status = p_status,
      first_air_date = p_first_air_date,
      genres = p_genres,
      vote_average = p_vote_average,
      vote_count = p_vote_count,
      last_refreshed_at = now()
  where id = p_show_id;

  if not found then
    raise exception 'show not found: %', p_show_id;
  end if;

  insert into public.episodes (
    show_id, tmdb_episode_id, season_number, episode_number,
    name, overview, air_date, still_path, runtime, vote_average, vote_count
  )
  select
    p_show_id,
    (e ->> 'tmdb_episode_id')::integer,
    (e ->> 'season_number')::integer,
    (e ->> 'episode_number')::integer,
    e ->> 'name',
    e ->> 'overview',
    (e ->> 'air_date')::date,
    e ->> 'still_path',
    (e ->> 'runtime')::integer,
    (e ->> 'vote_average')::numeric,
    (e ->> 'vote_count')::integer
  from jsonb_array_elements(p_episodes) as e
  on conflict (show_id, season_number, episode_number)
  do update set
    tmdb_episode_id = excluded.tmdb_episode_id,
    name = excluded.name,
    overview = excluded.overview,
    air_date = excluded.air_date,
    still_path = excluded.still_path,
    runtime = excluded.runtime,
    vote_average = excluded.vote_average,
    vote_count = excluded.vote_count;

  return p_show_id;
end;
$$;

revoke execute on function public.refresh_show_with_episodes from public;
grant execute on function public.refresh_show_with_episodes to authenticated;
