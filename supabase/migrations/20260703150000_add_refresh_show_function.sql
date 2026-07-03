-- Refreshes a show's metadata and upserts its episode list from a fresh
-- TMDB snapshot. Existing episodes are matched by (show_id, season_number,
-- episode_number) and updated in place, so their id — and therefore any
-- watched_episodes row referencing it — is preserved across a refresh.
create or replace function public.refresh_show_with_episodes(
  p_show_id uuid,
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
begin
  update public.shows
  set name = p_name,
      overview = p_overview,
      poster_path = p_poster_path,
      backdrop_path = p_backdrop_path,
      status = p_status,
      first_air_date = p_first_air_date,
      genres = p_genres,
      last_refreshed_at = now()
  where id = p_show_id;

  if not found then
    raise exception 'show not found: %', p_show_id;
  end if;

  insert into public.episodes (
    show_id, tmdb_episode_id, season_number, episode_number,
    name, overview, air_date, still_path, runtime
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
    (e ->> 'runtime')::integer
  from jsonb_array_elements(p_episodes) as e
  on conflict (show_id, season_number, episode_number)
  do update set
    tmdb_episode_id = excluded.tmdb_episode_id,
    name = excluded.name,
    overview = excluded.overview,
    air_date = excluded.air_date,
    still_path = excluded.still_path,
    runtime = excluded.runtime;

  return p_show_id;
end;
$$;

revoke execute on function public.refresh_show_with_episodes from public;
grant execute on function public.refresh_show_with_episodes to authenticated;
