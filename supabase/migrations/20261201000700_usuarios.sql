-- =============================================================================
-- Usuarios y equipos
-- Piezas de base de datos para la pantalla de usuarios y la Edge Function
-- admin-usuarios. La invitación y el bloqueo en Auth los hace la función con la
-- clave service_role (solo en el servidor); aquí queda lo que valida permisos.
-- =============================================================================

-- ¿Quien llama es administrador? La Edge Function lo pregunta con el token de la
-- persona antes de usar la clave service_role. Respeta la regla de 2FA (aal2).
create or replace function public.soy_admin()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select interno.es_admin()
$$;

-- Lista de usuarios para el administrador, con datos de Auth que la API no
-- expone: si ya aceptó la invitación y cuándo ingresó por última vez.
create or replace function public.admin_listar_usuarios()
returns table (
  id uuid,
  nombre text,
  correo text,
  telefono text,
  es_admin boolean,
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
    select p.id, p.nombre, p.correo, p.telefono, p.es_admin, p.activo, p.creado_en,
           u.invited_at, u.last_sign_in_at,
           -- Invitación pendiente: nunca ha ingresado ni confirmado su correo.
           (u.last_sign_in_at is null and u.email_confirmed_at is null),
           (select count(*)::integer from public.proyecto_miembros m where m.usuario_id = p.id)
    from public.perfiles p
    join auth.users u on u.id = p.id
    order by p.nombre;
end;
$$;

-- Si alguien deja el proyecto o cambia a un rol que no es de bodega, deja de
-- ser el encargado de bodega (el residente toma ese papel).
create or replace function interno.liberar_encargado()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'DELETE' or new.rol not in ('bodeguero', 'residente') then
    update public.proyectos
    set encargado_bodega_id = null
    where id = old.proyecto_id and encargado_bodega_id = old.usuario_id;
  end if;
  return null;
end;
$$;

create trigger liberar_encargado
  after delete or update of rol on public.proyecto_miembros
  for each row execute function interno.liberar_encargado();

revoke all on function public.soy_admin() from public, anon;
revoke all on function public.admin_listar_usuarios() from public, anon;
grant execute on function public.soy_admin() to authenticated;
grant execute on function public.admin_listar_usuarios() to authenticated;
