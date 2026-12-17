-- =====================================================================
-- Logging streak for the Stats screen: how many days in a row you logged
-- something, now and at best. It needs your whole history, so it's counted
-- here instead of sending every day to the app.
-- =====================================================================

-- p_today comes from the app: days are in the user's local time zone.
-- The current streak runs up to today, or up to yesterday while today is
-- still empty, so it doesn't drop to 0 every morning.
create function public.logging_streak(p_today date)
returns table (current_days int, best_days int)
language sql stable
security invoker set search_path = ''
as $$
  with days as (
    select distinct day from public.diary_entries
    where user_id = auth.uid() and day <= p_today
  ),
  -- Consecutive days minus their row number give the same date: one run.
  runs as (
    select day - (row_number() over (order by day))::int as run, day from days
  ),
  lengths as (
    select count(*)::int as length, max(day) as last_day from runs group by run
  )
  select
    coalesce((select length from lengths where last_day >= p_today - 1), 0),
    coalesce((select max(length) from lengths), 0)
$$;
