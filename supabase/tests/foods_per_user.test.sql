-- Foods belong to the user who saved them: nobody sees, changes or is
-- blocked by someone else's foods. Run with `npx supabase test db`.
begin;
create extension if not exists pgtap with schema extensions;
select plan(18);

-- Two users of our own, so the test doesn't depend on the seed data.
insert into auth.users (id, email, aud, role) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'a@foods.test', 'authenticated', 'authenticated'),
  ('bbbbbbbb-0000-0000-0000-000000000002', 'b@foods.test', 'authenticated', 'authenticated');

-- ----------------------------------------------------------- as user A
set local role authenticated;
set local request.jwt.claims = '{"sub":"aaaaaaaa-0000-0000-0000-000000000001"}';

select lives_ok(
  $$ insert into foods (id, name, barcode, kcal_100g, protein_100g, carbs_100g, fat_100g)
     values ('aaaaaaaa-f00d-0000-0000-000000000001', 'A apple', '8710000000001', 52, 0.3, 14, 0.2) $$,
  'A can add a food without saying who owns it'
);
select is(
  (select created_by from foods where id = 'aaaaaaaa-f00d-0000-0000-000000000001'),
  'aaaaaaaa-0000-0000-0000-000000000001'::uuid,
  'the food is owned by whoever added it'
);
select throws_ok(
  $$ insert into foods (name, kcal_100g, protein_100g, carbs_100g, fat_100g, created_by)
     values ('Not mine', 1, 1, 1, 1, 'bbbbbbbb-0000-0000-0000-000000000002') $$,
  '42501', null,
  'A can''t add a food in B''s name'
);
select throws_ok(
  $$ update foods set created_by = 'bbbbbbbb-0000-0000-0000-000000000002'
     where id = 'aaaaaaaa-f00d-0000-0000-000000000001' $$,
  '42501', null,
  'A can''t hand a food over to B'
);

-- ----------------------------------------------------------- as user B
set local request.jwt.claims = '{"sub":"bbbbbbbb-0000-0000-0000-000000000002"}';

select lives_ok(
  $$ insert into foods (id, name, barcode, kcal_100g, protein_100g, carbs_100g, fat_100g)
     values ('bbbbbbbb-f00d-0000-0000-000000000001', 'B apple', '8710000000001', 50, 0.4, 13, 0.1) $$,
  'B can save a food with a barcode A already has'
);
select throws_ok(
  $$ insert into foods (name, barcode, kcal_100g, protein_100g, carbs_100g, fat_100g)
     values ('B apple again', '8710000000001', 1, 1, 1, 1) $$,
  '23505', null,
  'B can''t save a second food with a barcode B already has'
);
select lives_ok(
  $$ insert into foods (name, kcal_100g, protein_100g, carbs_100g, fat_100g)
     values ('Soup', 40, 2, 5, 1), ('Stew', 90, 6, 8, 4) $$,
  'several foods without a barcode are fine'
);
select results_eq(
  'select name from foods order by name',
  $$ values ('B apple'), ('Soup'), ('Stew') $$,
  'B sees only B''s foods'
);
select results_eq(
  $$ select id from foods where barcode = '8710000000001' $$,
  $$ values ('bbbbbbbb-f00d-0000-0000-000000000001'::uuid) $$,
  'scanning the barcode finds B''s own food'
);

-- ----------------------------------------------------------- back to A
set local request.jwt.claims = '{"sub":"aaaaaaaa-0000-0000-0000-000000000001"}';

select results_eq('select name from foods', $$ values ('A apple') $$, 'A sees only A''s foods');
select is_empty(
  $$ select 1 from foods where id = 'bbbbbbbb-f00d-0000-0000-000000000001' $$,
  'A can''t read B''s food'
);
select results_eq(
  $$ with changed as (update foods set name = 'Mine now' where id = 'bbbbbbbb-f00d-0000-0000-000000000001' returning 1)
     select count(*)::int from changed $$,
  $$ values (0) $$,
  'A''s update of B''s food changes nothing'
);
select results_eq(
  $$ with gone as (delete from foods where id = 'bbbbbbbb-f00d-0000-0000-000000000001' returning 1)
     select count(*)::int from gone $$,
  $$ values (0) $$,
  'A''s delete of B''s food removes nothing'
);

-- Deleting a food: a logged meal keeps its snapshot and loses the link.
insert into diary_entries (id, day, meal, food_id, food_name, grams, kcal, protein, carbs, fat)
values ('aaaaaaaa-d1a7-0000-0000-000000000001', '2026-12-19', 'lunch',
        'aaaaaaaa-f00d-0000-0000-000000000001', 'A apple', 150, 78, 0.5, 21, 0.3);
delete from foods where id = 'aaaaaaaa-f00d-0000-0000-000000000001';
select results_eq(
  $$ select food_id, food_name, kcal from diary_entries where id = 'aaaaaaaa-d1a7-0000-0000-000000000001' $$,
  $$ values (null::uuid, 'A apple', 78::numeric) $$,
  'deleting a food keeps the logged meal with its snapshot'
);

-- ----------------------------------------------------------- as the owner
reset role;

select is(
  (select name from foods where id = 'bbbbbbbb-f00d-0000-0000-000000000001'),
  'B apple',
  'B''s food is untouched by A'
);
select col_not_null('public', 'foods', 'created_by', 'every food has an owner');

insert into diary_entries (user_id, day, meal, food_id, food_name, grams, kcal, protein, carbs, fat)
values ('bbbbbbbb-0000-0000-0000-000000000002', '2026-12-19', 'dinner',
        'bbbbbbbb-f00d-0000-0000-000000000001', 'B apple', 100, 50, 0.4, 13, 0.1);
select lives_ok(
  $$ delete from auth.users where id = 'bbbbbbbb-0000-0000-0000-000000000002' $$,
  'a user with foods and diary entries can be deleted'
);
select is_empty(
  $$ select 1 from foods where created_by = 'bbbbbbbb-0000-0000-0000-000000000002' $$,
  'their foods go with them'
);

select * from finish();
rollback;
