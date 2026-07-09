-- supabase/migrations/20260709130000_add_library_stats_function.sql

-- Aggregates every stat the /stats page needs into one jsonb payload, so
-- the page makes a single round trip. Specials (season 0) are excluded
-- from watched-episode counts, minutes, and monthly activity, matching
-- show_progress / next_unseen_episode. Genre breakdown counts distinct
-- shows, not episodes, so one long-running show can't dominate the
-- ranking; ties break alphabetically. Monthly activity is zero-filled for
-- the trailing 12 months (including the current one) via generate_series,
-- oldest first.
create or replace function public.get_library_stats()
returns jsonb
language sql
security invoker
set search_path = ''
stable
as $$
  with watched as (
    select e.runtime
    from public.watched_episodes we
    join public.episodes e on e.id = we.episode_id
    where e.season_number <> 0
  ),
  status_counts as (
    select s.value as status, count(sh.id) as count
    from unnest(enum_range(null::public.watch_status)) as s(value)
    left join public.shows sh on sh.watch_status = s.value
    group by s.value
  ),
  genre_counts as (
    select genre, count(*) as count
    from (
      select distinct sh.id, unnest(sh.genres) as genre
      from public.shows sh
    ) per_show_genre
    group by genre
    order by count desc, genre asc
    limit 5
  ),
  months as (
    select generate_series(
      date_trunc('month', now()) - interval '11 months',
      date_trunc('month', now()),
      interval '1 month'
    ) as month_start
  ),
  watched_by_month as (
    select
      we.episode_id,
      date_trunc('month', we.watched_at) as watched_month
    from public.watched_episodes we
    join public.episodes e on e.id = we.episode_id
    where e.season_number <> 0
  ),
  monthly_counts as (
    select m.month_start, count(w.episode_id) as count
    from months m
    left join watched_by_month w on w.watched_month = m.month_start
    group by m.month_start
    order by m.month_start
  )
  select jsonb_build_object(
    'total_shows', (select count(*) from public.shows),
    'total_watched_episodes', (select count(*) from watched),
    'total_watch_minutes', (select coalesce(sum(runtime), 0) from watched),
    'status_breakdown', (select jsonb_object_agg(status::text, count) from status_counts),
    'genre_breakdown', (
      select coalesce(jsonb_agg(jsonb_build_object('genre', genre, 'count', count)), '[]'::jsonb)
      from genre_counts
    ),
    'monthly_activity', (
      select coalesce(
        jsonb_agg(jsonb_build_object('month', to_char(month_start, 'YYYY-MM'), 'count', count)),
        '[]'::jsonb
      )
      from monthly_counts
    )
  );
$$;

revoke execute on function public.get_library_stats from public;
grant execute on function public.get_library_stats to authenticated;
