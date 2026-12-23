-- ---------------------------------------------------------------------
-- When a saved meal was last logged, so the Log page can suggest the one
-- you had most recently first. Null until it's logged for the first time.
-- The app sets it after logging the meal; Undo leaves it as it is.
-- The existing "own saved meals" policy (for all) covers updating it.
-- ---------------------------------------------------------------------
alter table saved_meals add column last_logged_at timestamptz;
