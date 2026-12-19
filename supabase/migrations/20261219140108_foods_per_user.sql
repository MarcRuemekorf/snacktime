-- =====================================================================
-- Foods per user instead of one shared library.
-- The library was shared because Snacktime started as a tracker for two
-- people. It is meant for many users now, so every food belongs to the
-- person who saved it: nobody sees, edits or is blocked by someone
-- else's foods. Foods that other people logged or put in a saved meal
-- are copied to them first, so no diary or saved meal loses its food.
-- =====================================================================

-- 1. A barcode was unique in the whole table; copies need to keep theirs.
alter table foods drop constraint foods_barcode_key;

-- 2. Every (user, food) where a user's diary or saved meal points at a food
-- that isn't theirs, once per pair, with the id its copy will get.
create temporary table food_moves (
  user_id uuid not null,
  old_id  uuid not null,
  new_id  uuid not null default gen_random_uuid(),
  primary key (user_id, old_id)
) on commit drop;

insert into food_moves (user_id, old_id)
select d.user_id, d.food_id
from diary_entries d
join foods f on f.id = d.food_id
where f.created_by is distinct from d.user_id
union
select m.user_id, i.food_id
from saved_meal_items i
join saved_meals m on m.id = i.saved_meal_id
join foods f on f.id = i.food_id
where f.created_by is distinct from m.user_id;

-- 3. One copy per pair, owned by that user.
insert into foods (id, name, brand, barcode, kcal_100g, protein_100g, carbs_100g, fat_100g,
                   serving_g, base_unit, units, created_by, created_at)
select mv.new_id, f.name, f.brand, f.barcode, f.kcal_100g, f.protein_100g, f.carbs_100g, f.fat_100g,
       f.serving_g, f.base_unit, f.units, mv.user_id, f.created_at
from food_moves mv
join foods f on f.id = mv.old_id;

-- 4. Point each user's rows at their own copy.
update diary_entries d
set food_id = mv.new_id
from food_moves mv
where mv.user_id = d.user_id and mv.old_id = d.food_id;

update saved_meal_items i
set food_id = mv.new_id
from food_moves mv, saved_meals m
where m.id = i.saved_meal_id and mv.user_id = m.user_id and mv.old_id = i.food_id;

-- 5. Foods without an owner (their account was deleted). Everyone who used
-- one has a copy now, so nothing points at them any more.
delete from foods where created_by is null;

-- 6. A user may now have two foods with one barcode: their own and a copy.
-- Keep the oldest, point their rows at it and drop the others. Every row
-- points at its own user's foods by now, so matching on the food is enough.
create temporary table food_duplicates on commit drop as
select id, keep_id
from (
  select id, first_value(id) over (partition by created_by, barcode order by created_at, id) as keep_id
  from foods
  where barcode is not null
) ranked
where id <> keep_id;

update diary_entries d set food_id = x.keep_id from food_duplicates x where d.food_id = x.id;
update saved_meal_items i set food_id = x.keep_id from food_duplicates x where i.food_id = x.id;
delete from foods where id in (select id from food_duplicates);

-- Unique per user. Foods without a barcode stay allowed, as many as you like.
alter table foods add constraint foods_created_by_barcode_key unique (created_by, barcode);

-- 7. Every food has an owner, and goes when its owner's account goes.
alter table foods
  alter column created_by set not null,
  drop constraint foods_created_by_fkey,
  add constraint foods_created_by_fkey foreign key (created_by) references auth.users on delete cascade;

-- 8. The lists filter on the owner and sort by name.
drop index foods_name_idx;
create index foods_created_by_name_idx on foods (created_by, lower(name));

-- 9. Only your own foods.
drop policy "foods: read" on foods;
drop policy "foods: add" on foods;
drop policy "foods: update" on foods;
drop policy "foods: delete own" on foods;

create policy "own foods: read"   on foods for select to authenticated using (created_by = auth.uid());
create policy "own foods: add"    on foods for insert to authenticated with check (created_by = auth.uid());
create policy "own foods: update" on foods for update to authenticated
  using (created_by = auth.uid()) with check (created_by = auth.uid());
create policy "own foods: delete" on foods for delete to authenticated using (created_by = auth.uid());
