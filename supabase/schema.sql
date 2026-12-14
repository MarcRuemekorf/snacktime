-- =====================================================================
-- Macro tracker — database schema
-- Run this once in Supabase: Dashboard → SQL Editor → New query → Run.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Meal types: every diary entry and saved meal belongs to one of these.
-- ---------------------------------------------------------------------
create type meal_type as enum ('breakfast', 'lunch', 'dinner', 'snack');

-- ---------------------------------------------------------------------
-- profiles: one row per user, holds the daily targets.
-- A row is created automatically when a user is added (trigger below).
-- ---------------------------------------------------------------------
create table profiles (
  id             uuid primary key references auth.users on delete cascade,
  display_name   text,
  target_kcal    integer not null default 2000,
  target_protein integer not null default 120,
  target_carbs   integer not null default 220,
  target_fat     integer not null default 70
);

create function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = ''
as $$
begin
  insert into public.profiles (id) values (new.id);
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- ---------------------------------------------------------------------
-- foods: the SHARED food library. Scan a product once and you both
-- can use it. All nutrition values are stored per 100 g, always.
-- ---------------------------------------------------------------------
create table foods (
  id            uuid primary key default gen_random_uuid(),
  name          text not null,
  brand         text,
  barcode       text unique,               -- null for home-made / unpackaged food
  kcal_100g     numeric not null check (kcal_100g >= 0),
  protein_100g  numeric not null check (protein_100g >= 0),
  carbs_100g    numeric not null check (carbs_100g >= 0),
  fat_100g      numeric not null check (fat_100g >= 0),
  serving_g     numeric check (serving_g > 0),  -- optional "1 portion = X g"
  created_by    uuid references auth.users on delete set null default auth.uid(),
  created_at    timestamptz not null default now()
);

create index foods_name_idx on foods (lower(name));

-- ---------------------------------------------------------------------
-- diary_entries: what each user ate, per day and meal.
-- The macros are stored as a snapshot, so editing a food later never
-- changes what you logged in the past.
-- ---------------------------------------------------------------------
create table diary_entries (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users on delete cascade,
  day         date not null,
  meal        meal_type not null,
  food_id     uuid references foods on delete set null,
  food_name   text not null,
  grams       numeric not null check (grams > 0),
  kcal        numeric not null,
  protein     numeric not null,
  carbs       numeric not null,
  fat         numeric not null,
  created_at  timestamptz not null default now()
);

create index diary_entries_day_idx    on diary_entries (user_id, day);
create index diary_entries_recent_idx on diary_entries (user_id, meal, created_at desc);

-- ---------------------------------------------------------------------
-- saved_meals + saved_meal_items: reusable combinations
-- ("my usual breakfast"). Personal per user.
-- ---------------------------------------------------------------------
create table saved_meals (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users on delete cascade,
  name        text not null,
  meal        meal_type,                   -- which meal it is usually for (optional)
  created_at  timestamptz not null default now()
);

create table saved_meal_items (
  id             uuid primary key default gen_random_uuid(),
  saved_meal_id  uuid not null references saved_meals on delete cascade,
  food_id        uuid not null references foods on delete cascade,
  grams          numeric not null check (grams > 0)
);

-- =====================================================================
-- Row Level Security: who may read/write what.
-- =====================================================================
alter table profiles         enable row level security;
alter table foods            enable row level security;
alter table diary_entries    enable row level security;
alter table saved_meals      enable row level security;
alter table saved_meal_items enable row level security;

-- Profiles: only your own.
create policy "own profile: read"   on profiles for select to authenticated using (id = auth.uid());
create policy "own profile: update" on profiles for update to authenticated using (id = auth.uid());

-- Foods: shared library — any signed-in user can read, add and fix foods.
create policy "foods: read"   on foods for select to authenticated using (true);
create policy "foods: add"    on foods for insert to authenticated with check (true);
create policy "foods: update" on foods for update to authenticated using (true);
create policy "foods: delete own" on foods for delete to authenticated using (created_by = auth.uid());

-- Diary: only your own entries.
create policy "own diary" on diary_entries for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Saved meals: only your own.
create policy "own saved meals" on saved_meals for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy "own saved meal items" on saved_meal_items for all to authenticated
  using (exists (select 1 from saved_meals m where m.id = saved_meal_id and m.user_id = auth.uid()))
  with check (exists (select 1 from saved_meals m where m.id = saved_meal_id and m.user_id = auth.uid()));
