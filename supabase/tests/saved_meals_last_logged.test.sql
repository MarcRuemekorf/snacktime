-- A saved meal remembers when it was last logged (for the Log page's
-- suggestions). Only its owner can set that. Run with `npx supabase test db`.
begin;
create extension if not exists pgtap with schema extensions;
select plan(4);

-- Two users of our own, so the test doesn't depend on the seed data.
insert into auth.users (id, email, aud, role) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'a@saved.test', 'authenticated', 'authenticated'),
  ('bbbbbbbb-0000-0000-0000-000000000002', 'b@saved.test', 'authenticated', 'authenticated');
insert into saved_meals (id, user_id, name, meal) values
  ('aaaaaaaa-5a7e-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001', 'A dinner', 'dinner'),
  ('bbbbbbbb-5a7e-0000-0000-000000000002', 'bbbbbbbb-0000-0000-0000-000000000002', 'B dinner', 'dinner');

select is(
  (select last_logged_at from saved_meals where id = 'aaaaaaaa-5a7e-0000-0000-000000000001'),
  null,
  'a saved meal starts out never logged'
);

-- ----------------------------------------------------------- as user A
set local role authenticated;
set local request.jwt.claims = '{"sub":"aaaaaaaa-0000-0000-0000-000000000001"}';

update saved_meals set last_logged_at = '2026-12-23 12:00+00' where id = 'aaaaaaaa-5a7e-0000-0000-000000000001';
select is(
  (select last_logged_at from saved_meals where id = 'aaaaaaaa-5a7e-0000-0000-000000000001'),
  '2026-12-23 12:00+00'::timestamptz,
  'A can set when their own saved meal was last logged'
);

-- Row-level security hides B's meal, so the update finds nothing to change.
select is_empty(
  $$ update saved_meals set last_logged_at = now()
     where id = 'bbbbbbbb-5a7e-0000-0000-000000000002' returning id $$,
  'A can''t set it on B''s saved meal'
);

-- ----------------------------------------------------------- as the database owner
reset role;
select is(
  (select last_logged_at from saved_meals where id = 'bbbbbbbb-5a7e-0000-0000-000000000002'),
  null,
  'B''s saved meal is unchanged'
);

select * from finish();
rollback;
