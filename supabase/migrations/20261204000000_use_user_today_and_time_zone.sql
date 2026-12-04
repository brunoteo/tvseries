-- The database runs in UTC, but "aired" and "this month" belong to the
-- user's own calendar. The app now passes its day and time zone. Defaults
-- keep the old UTC behaviour, so a client deployed before this change
-- still works.

-- Changing the parameters means a new signature: drop the old one so the
-- RPC is not ambiguous.
drop function if exists public.next_unseen_episode(uuid);

-- Earliest aired, unwatched, non-special episode for a show, where "aired"
-- means on or before the user's today.
create function public.next_unseen_episode(
  p_show_id uuid,
  p_today date default current_date
)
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
    and e.air_date <= p_today
    and not exists (
      select 1 from public.watched_episodes we
      where we.episode_id = e.id
    )
  order by e.season_number, e.episode_number
  limit 1;
$$;

revoke execute on function public.next_unseen_episode from public;
grant execute on function public.next_unseen_episode to authenticated;

drop function if exists public.get_library_stats();

-- Same payload as before; monthly activity is now bucketed by calendar
-- month in p_time_zone (an IANA name, e.g. 'Europe/Rome').
create function public.get_library_stats(p_time_zone text default 'UTC')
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
      date_trunc('month', now() at time zone p_time_zone) - interval '11 months',
      date_trunc('month', now() at time zone p_time_zone),
      interval '1 month'
    ) as month_start
  ),
  watched_by_month as (
    select
      we.episode_id,
      date_trunc('month', we.watched_at at time zone p_time_zone) as watched_month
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
