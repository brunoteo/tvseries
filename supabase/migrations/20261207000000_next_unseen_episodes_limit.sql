-- Home shows the next episode of each show; with the one after it in hand,
-- marking an episode watched can move the card on at once instead of
-- waiting for the save. p_limit defaults to 1, so a client deployed before
-- this change gets the same single row as before.

drop function if exists public.next_unseen_episode(uuid, date);

-- Earliest aired, unwatched, non-special episodes for a show, in watch
-- order, where "aired" means on or before the user's today.
create function public.next_unseen_episode(
  p_show_id uuid,
  p_today date default current_date,
  p_limit integer default 1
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
  limit p_limit;
$$;

revoke execute on function public.next_unseen_episode from public;
grant execute on function public.next_unseen_episode to authenticated;
