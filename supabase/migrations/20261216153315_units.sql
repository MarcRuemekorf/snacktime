-- =====================================================================
-- Units ("1 bowl = 60 g") and foods measured per 100 ml.
-- Only adds columns, so the app before this change keeps working.
-- =====================================================================

-- ---------------------------------------------------------------------
-- foods: the nutrition columns (kcal_100g, ...) now mean per 100 of the
-- base unit: grams for most foods, millilitres for drinks.
-- ---------------------------------------------------------------------
alter table foods
  add column base_unit text not null default 'g' check (base_unit in ('g', 'ml')),
  -- [{"name": "Bowl", "amount": 60}]: one bowl is 60 of the base unit.
  add column units jsonb not null default '[]' check (jsonb_typeof(units) = 'array');

-- The old single portion becomes the first unit. serving_g itself is no longer
-- read and goes in a later migration, once no deployed app writes it.
update foods
set units = jsonb_build_array(jsonb_build_object('name', 'Portion', 'amount', serving_g))
where serving_g is not null;

-- ---------------------------------------------------------------------
-- diary_entries: `grams` is now the amount in the food's base unit. The
-- base unit is part of the snapshot, like the name and macros, and so is
-- the unit you logged it in ("1 piece"), for "last time".
-- ---------------------------------------------------------------------
alter table diary_entries
  add column base_unit text not null default 'g' check (base_unit in ('g', 'ml')),
  add column unit_name text,
  add column unit_count numeric check (unit_count > 0),
  add constraint diary_entries_unit_check check ((unit_name is null) = (unit_count is null));
