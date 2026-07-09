-- Speeds up library queries at scale: shows.user_id is filtered on every
-- query (RLS), plus watch_status/is_favourite filters and added_at sort.
-- watched_episodes join on episode_id had no supporting index (its PK is
-- (user_id, episode_id), which doesn't help an episode_id-only lookup).
create index shows_user_added_idx on public.shows (user_id, added_at desc);
create index shows_user_status_idx on public.shows (user_id, watch_status);
create index shows_user_favourite_idx on public.shows (user_id, is_favourite) where is_favourite;
create index watched_episodes_episode_id_idx on public.watched_episodes (episode_id);
