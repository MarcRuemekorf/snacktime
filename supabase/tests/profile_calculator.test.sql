-- The calculator's answers on profiles: the checks keep out bad values, and
-- nobody can read or change someone else's answers. Run with `npx supabase test db`.
begin;
create extension if not exists pgtap with schema extensions;
select plan(14);

-- Two users of our own; the trigger gives each a profile.
insert into auth.users (id, email, aud, role) values
  ('aaaaaaaa-0000-0000-0000-0000000000c1', 'a@calc.test', 'authenticated', 'authenticated'),
  ('bbbbbbbb-0000-0000-0000-0000000000c2', 'b@calc.test', 'authenticated', 'authenticated');

-- ----------------------------------------------------------- as user A
set local role authenticated;
set local request.jwt.claims = '{"sub":"aaaaaaaa-0000-0000-0000-0000000000c1"}';

select lives_ok(
  $$ update profiles set calc_sex = 'male', calc_birth_year = 1992, calc_height_cm = 180,
       calc_weight_kg = 82.5, calc_daily_life = 'sitting', calc_workouts = '3-4', calc_goal = 'lose',
       calc_target_kg = 78, calc_pace = 'steady', calc_at = '2026-12-22' $$,
  'A can save the calculator''s answers'
);

select throws_ok($$ update profiles set calc_sex = 'other' $$, '23514', null, 'sex is male or female');
select throws_ok($$ update profiles set calc_birth_year = 1800 $$, '23514', null, 'the birth year is realistic');
select throws_ok($$ update profiles set calc_height_cm = 99 $$, '23514', null, 'height is at least 100 cm');
select throws_ok($$ update profiles set calc_weight_kg = 301 $$, '23514', null, 'weight is at most 300 kg');
select throws_ok($$ update profiles set calc_daily_life = 'lazy' $$, '23514', null, 'daily life is one of the three');
select throws_ok($$ update profiles set calc_workouts = '7' $$, '23514', null, 'workouts is one of the four ranges');
select throws_ok($$ update profiles set calc_goal = 'bulk' $$, '23514', null, 'goal is lose, maintain or gain');
select throws_ok($$ update profiles set calc_target_kg = 20 $$, '23514', null, 'target weight is at least 30 kg');
select throws_ok($$ update profiles set calc_pace = 'turbo' $$, '23514', null, 'pace is easy, steady or fast');

-- ----------------------------------------------------------- as user B
set local request.jwt.claims = '{"sub":"bbbbbbbb-0000-0000-0000-0000000000c2"}';

select is(
  (select count(*) from profiles where id = 'aaaaaaaa-0000-0000-0000-0000000000c1'),
  0::bigint,
  'B can''t see A''s profile or answers'
);
select lives_ok(
  $$ update profiles set calc_weight_kg = 40, calc_at = null where id = 'aaaaaaaa-0000-0000-0000-0000000000c1' $$,
  'B''s update of A''s answers runs but touches nothing'
);

-- ----------------------------------------------------------- back as A
set local request.jwt.claims = '{"sub":"aaaaaaaa-0000-0000-0000-0000000000c1"}';

select is(
  (select calc_weight_kg from profiles where id = 'aaaaaaaa-0000-0000-0000-0000000000c1'),
  82.5::numeric,
  'A''s weight is unchanged'
);
select is(
  (select calc_at from profiles where id = 'aaaaaaaa-0000-0000-0000-0000000000c1'),
  '2026-12-22'::date,
  'A''s calculation date is unchanged'
);

select * from finish();
rollback;
