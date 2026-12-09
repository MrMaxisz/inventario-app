-- =============================================================================
-- USUARIOS DE DEMOSTRACIÓN · SOLO PARA EL ENTORNO LOCAL (supabase start).
-- Todos son ficticios. Contraseña común de demo: Demo-Inventario-2026
-- En Supabase en la nube NO se usa este archivo: los usuarios se crean con
-- scripts/crear-usuarios-demo.mjs (ver docs/08-despliegue.md).
-- =============================================================================
do $$
declare
  u record;
begin
  for u in
    select * from (values
      ('00000000-0000-4000-8000-000000000001'::uuid, 'admin@demo.test',     'Administración Demo'),
      ('00000000-0000-4000-8000-000000000002'::uuid, 'compras@demo.test',   'Compras Demo'),
      ('00000000-0000-4000-8000-000000000003'::uuid, 'gerente@demo.test',   'Gerente Demo'),
      ('00000000-0000-4000-8000-000000000004'::uuid, 'bodega@demo.test',    'Bodeguero Demo'),
      ('00000000-0000-4000-8000-000000000005'::uuid, 'residente@demo.test', 'Residente Demo'),
      ('00000000-0000-4000-8000-000000000006'::uuid, 'tecnico@demo.test',   'Técnico Demo'),
      ('00000000-0000-4000-8000-000000000008'::uuid, 'transporte@demo.test', 'Transporte Demo'),
      ('00000000-0000-4000-8000-000000000007'::uuid, 'lectura@demo.test',   'Consulta Demo')
    ) as t(id, correo, nombre)
  loop
    insert into auth.users (
      instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
      confirmation_token, recovery_token, email_change_token_new, email_change)
    values (
      '00000000-0000-0000-0000-000000000000', u.id, 'authenticated', 'authenticated', u.correo,
      extensions.crypt('Demo-Inventario-2026', extensions.gen_salt('bf')), now(),
      '{"provider":"email","providers":["email"]}', jsonb_build_object('nombre', u.nombre), now(), now(),
      '', '', '', '');
    insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
    values (
      gen_random_uuid(), u.id, u.id::text,
      jsonb_build_object('sub', u.id::text, 'email', u.correo, 'email_verified', true),
      'email', now(), now(), now());
  end loop;
end;
$$;

update public.perfiles set es_admin = true where correo = 'admin@demo.test';
