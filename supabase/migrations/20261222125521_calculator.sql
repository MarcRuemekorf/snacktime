-- ---------------------------------------------------------------------
-- The targets calculator's answers, kept on the profile so Recalculate
-- can start from them. All optional: null until someone uses it.
-- calc_at set means the current targets came from the calculator; saving
-- targets by hand clears it again. The existing profile policies (read and
-- update only your own row) cover these columns too.
-- ---------------------------------------------------------------------
alter table profiles
  add column calc_sex        text    check (calc_sex in ('male', 'female')),
  -- The birth year rather than the age, so the age keeps up by itself.
  add column calc_birth_year integer check (calc_birth_year between 1900 and 2100),
  add column calc_height_cm  numeric check (calc_height_cm between 100 and 250),
  add column calc_weight_kg  numeric check (calc_weight_kg between 30 and 300),
  add column calc_daily_life text    check (calc_daily_life in ('sitting', 'feet', 'physical')),
  add column calc_workouts   text    check (calc_workouts in ('0', '1-2', '3-4', '5+')),
  add column calc_goal       text    check (calc_goal in ('lose', 'maintain', 'gain')),
  add column calc_target_kg  numeric check (calc_target_kg between 30 and 300),
  add column calc_pace       text    check (calc_pace in ('easy', 'steady', 'fast')),
  add column calc_at         date;
