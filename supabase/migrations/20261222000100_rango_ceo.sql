-- Rango «CEO» para el dueño (18/12/2026).
-- Es un administrador con otra etiqueta: ve todas las obras y puede todo lo que
-- hace el admin (también la verificación en dos pasos). Solo cambia cómo se
-- muestra a la par del nombre. Lo asigna un administrador.

alter table public.perfiles add column es_ceo boolean not null default false;
alter table public.perfiles add constraint perfiles_ceo_es_admin check (not es_ceo or es_admin);
comment on column public.perfiles.es_ceo is
  'Dueño de la empresa. Siempre es administrador; la app lo muestra como «CEO».';

grant select (es_ceo) on public.perfiles to authenticated;

-- Hacer o quitar CEO. Hacerlo CEO también lo hace administrador; quitarle CEO
-- lo deja como administrador.
create or replace function public.admin_marcar_ceo(p_usuario uuid, p_es_ceo boolean)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform interno.exigir(interno.es_admin(), 'Solo el administrador administra usuarios', '42501');
  perform interno.exigir(p_es_ceo is not null, 'Indica si es CEO o no');
  update public.perfiles
  set es_ceo = p_es_ceo,
      es_admin = es_admin or p_es_ceo
  where id = p_usuario and not es_invitado
    and (activo or not p_es_ceo);
  perform interno.exigir(found, 'El usuario no existe, está desactivado o es invitado');
end;
$$;

-- Quitar el rol de administrador también quita CEO (un CEO siempre es admin).
create or replace function public.admin_actualizar_usuario(
  p_usuario uuid,
  p_nombre text default null,
  p_telefono text default null,
  p_es_admin boolean default null,
  p_activo boolean default null)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform interno.exigir(interno.es_admin(), 'Solo el administrador administra usuarios', '42501');
  perform interno.exigir(
    p_usuario <> auth.uid() or (coalesce(p_activo, true) and coalesce(p_es_admin, true)),
    'No puedes desactivarte ni quitarte el rol de administrador a ti mismo');
  update public.perfiles
  set nombre = coalesce(nullif(trim(p_nombre), ''), nombre),
      telefono = coalesce(p_telefono, telefono),
      es_admin = coalesce(p_es_admin, es_admin),
      es_ceo = es_ceo and coalesce(p_es_admin, es_admin),
      activo = coalesce(p_activo, activo)
  where id = p_usuario;
  perform interno.exigir(found, 'El usuario no existe');
end;
$$;

-- La lista de usuarios trae la marca de CEO.
drop function public.admin_listar_usuarios();
create function public.admin_listar_usuarios()
returns table (
  id uuid,
  nombre text,
  correo text,
  telefono text,
  es_admin boolean,
  es_ceo boolean,
  activo boolean,
  creado_en timestamptz,
  invitado_en timestamptz,
  ultimo_ingreso timestamptz,
  pendiente boolean,
  proyectos integer)
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform interno.exigir(interno.es_admin(), 'Solo el administrador administra usuarios', '42501');
  return query
    select p.id, p.nombre, p.correo, p.telefono, p.es_admin, p.es_ceo, p.activo, p.creado_en,
           u.invited_at, u.last_sign_in_at,
           -- Invitación pendiente: nunca ha ingresado ni confirmado su correo.
           (u.last_sign_in_at is null and u.email_confirmed_at is null),
           (select count(*)::integer from public.proyecto_miembros m where m.usuario_id = p.id)
    from public.perfiles p
    join auth.users u on u.id = p.id
    where not p.es_invitado
    order by p.nombre;
end;
$$;

revoke all on function public.admin_marcar_ceo(uuid, boolean) from public, anon;
revoke all on function public.admin_listar_usuarios() from public, anon;
grant execute on function public.admin_marcar_ceo(uuid, boolean) to authenticated;
grant execute on function public.admin_listar_usuarios() to authenticated;
