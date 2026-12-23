-- ---------------------------------------------------------------------
-- Weigh-ins: one weight per user per day, for the Weight card on Stats.
-- Saving the same day again replaces it (the app upserts on user + day).
-- The bounds match calc_weight_kg in the calculator. A weigh-in never
-- changes the calculator's plan: calc_weight_kg stays the plan's start.
-- ---------------------------------------------------------------------
create table weights (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users on delete cascade,
  day         date not null,
  kg          numeric not null check (kg between 30 and 300),
  created_at  timestamptz not null default now(),
  unique (user_id, day)
);

alter table weights enable row level security;

create policy "own weights" on weights for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
