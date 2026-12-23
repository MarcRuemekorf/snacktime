-- Weigh-ins are per user, within the calculator's bounds, and one per day.
begin;
create extension if not exists pgtap with schema extensions;
select plan(9);

insert into auth.users (id, email, aud, role) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'a@weights.test', 'authenticated', 'authenticated'),
  ('bbbbbbbb-0000-0000-0000-000000000002', 'b@weights.test', 'authenticated', 'authenticated');

-- Seeded as the database owner: one weigh-in for B.
insert into weights (id, user_id, day, kg) values
  ('bbbbbbbb-1111-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-000000000002', '2026-12-01', 90);

-- As user A.
set local role authenticated;
set local request.jwt.claims = '{"sub":"aaaaaaaa-0000-0000-0000-000000000001"}';

select lives_ok(
  $$ insert into weights (day, kg) values ('2026-12-01', 80.6) $$,
  'A can add a weigh-in, which belongs to A by default'
);
select is((select count(*)::int from weights), 1, 'A sees only their own weigh-ins');
select throws_ok(
  $$ insert into weights (day, kg) values ('2026-12-01', 80.2) $$,
  '23505', null,
  'A can''t have two weigh-ins on the same day'
);
select lives_ok(
  $$ insert into weights (day, kg) values ('2026-12-01', 80.2)
     on conflict (user_id, day) do update set kg = excluded.kg $$,
  'Saving the same day again replaces it'
);
select is((select kg from weights where day = '2026-12-01'), 80.2::numeric, 'The day now holds the new weight');
select throws_ok(
  $$ insert into weights (day, kg) values ('2026-12-02', 29.9) $$,
  '23514', null,
  'A weight under 30 kg is refused'
);
select throws_ok(
  $$ insert into weights (day, kg) values ('2026-12-02', 300.1) $$,
  '23514', null,
  'A weight over 300 kg is refused'
);
select throws_ok(
  $$ insert into weights (user_id, day, kg) values ('bbbbbbbb-0000-0000-0000-000000000002', '2026-12-02', 80) $$,
  '42501', null,
  'A can''t add a weigh-in for B'
);
update weights set kg = 70 where user_id = 'bbbbbbbb-0000-0000-0000-000000000002';
delete from weights where user_id = 'bbbbbbbb-0000-0000-0000-000000000002';

-- As the database owner: B's weigh-in is untouched.
reset role;
select is(
  (select kg from weights where id = 'bbbbbbbb-1111-0000-0000-000000000001'), 90::numeric,
  'A can''t change or delete B''s weigh-in'
);

select * from finish();
rollback;
