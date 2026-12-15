-- =====================================================================
-- Local test data, loaded by `supabase db reset` (never on the live project).
-- Two accounts, so the shared food library can be tried with both:
--   one@snacktime.test / snacktime
--   two@snacktime.test / snacktime
-- =====================================================================

do $$
declare
  account record;
begin
  for account in
    select * from (values
      ('00000000-0000-0000-0000-000000000001'::uuid, 'one@snacktime.test', 'One'),
      ('00000000-0000-0000-0000-000000000002'::uuid, 'two@snacktime.test', 'Two')
    ) as a(id, email, display_name)
  loop
    insert into auth.users (
      instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
      confirmation_token, email_change, email_change_token_new, recovery_token
    ) values (
      '00000000-0000-0000-0000-000000000000', account.id, 'authenticated', 'authenticated',
      account.email, extensions.crypt('snacktime', extensions.gen_salt('bf')), now(),
      '{"provider":"email","providers":["email"]}', '{}', now(), now(),
      '', '', '', ''
    );

    insert into auth.identities (
      id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at
    ) values (
      gen_random_uuid(), account.id, account.id::text,
      jsonb_build_object('sub', account.id::text, 'email', account.email),
      'email', now(), now(), now()
    );

    -- The trigger on auth.users already created the profile
    update public.profiles set display_name = account.display_name where id = account.id;
  end loop;
end;
$$;
