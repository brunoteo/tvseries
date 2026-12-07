-- Home's "Up next" queue in one call. It used to take 1 query for the
-- watching shows plus 3 per show (next episodes, last watched time,
-- episodes left), about 19 for 6 shows, all repeated after every save.

-- One entry per watching show that has an aired, unwatched episode:
--   show            the shows row
--   next_episodes   the next 2 aired, unwatched episodes, in watch order
--   remaining       aired, unwatched, non-special episodes left
-- Most recently watched show first; shows never watched last, oldest added
-- first.
create function public.continue_watching(p_today date default current_date)
returns jsonb
language sql
security invoker
set search_path = ''
stable
as $$
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'show', to_jsonb(s),
        'next_episodes', next.episodes,
        'remaining', left_to_watch.remaining
      )
      order by last_watched.at desc nulls last, s.added_at
    ),
    '[]'::jsonb
  )
  from public.shows s
  cross join lateral (
    select jsonb_agg(to_jsonb(e) order by e.season_number, e.episode_number) as episodes
    from public.next_unseen_episode(s.id, p_today, 2) e
  ) next
  cross join lateral (
    select max(we.watched_at) as at
    from public.watched_episodes we
    join public.episodes e on e.id = we.episode_id
    where e.show_id = s.id
  ) last_watched
  cross join lateral (
    select count(*) as remaining
    from public.episodes e
    where e.show_id = s.id
      and e.season_number <> 0
      and e.air_date <= p_today
      and not exists (
        select 1 from public.watched_episodes we
        where we.episode_id = e.id
      )
  ) left_to_watch
  where s.watch_status = 'watching'
    and next.episodes is not null;
$$;

revoke execute on function public.continue_watching from public;
grant execute on function public.continue_watching to authenticated;
