-- =============================================================================
-- Endurecimiento (auditoría del 09/12/2026) y acceso de invitado
-- =============================================================================
-- 1. La verificación en dos pasos es obligatoria para administrar: es_admin()
--    exige siempre una sesión verificada (aal2). Antes solo la exigía si el
--    administrador ya la había activado.
-- 2. Invitado: la Edge Function entrar-invitado (solo si el servidor tiene
--    INVITADO_HABILITADO=true, es decir, en la demo) crea un usuario temporal con
--    app_metadata.invitado = true. Queda de solo lectura en todos los proyectos,
--    con costos visibles. Los invitados no aparecen en listas de usuarios ni de
--    equipo y no envían sugerencias. Se borran a las 24 horas. No se usa el
--    ingreso anónimo de Supabase porque exige abrir el registro público.
-- 3. Clave de envío: la app manda una clave por formulario en la cabecera
--    x-clave-envio. Si la misma clave llega dos veces (doble envío o reintento
--    tras un corte), el segundo intento se rechaza y no se duplica el movimiento.
-- 4. Un mismo material con la misma unidad no puede repetirse en una salida,
--    devolución, traslado o ajuste.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. 2FA obligatoria para administrar
-- -----------------------------------------------------------------------------
create or replace function interno.es_admin()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
           select 1 from public.perfiles p
           where p.id = auth.uid() and p.activo and p.es_admin)
         and coalesce(auth.jwt() ->> 'aal', '') = 'aal2'
$$;

-- -----------------------------------------------------------------------------
-- 2. Invitados
-- -----------------------------------------------------------------------------
alter table public.perfiles add column es_invitado boolean not null default false;
comment on column public.perfiles.es_invitado is
  'Usuario temporal de la demo (botón «Entrar como invitado»): solo lectura, invisible para los demás.';

create or replace function interno.es_invitado(p_usuario uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce((select p.es_invitado from public.perfiles p where p.id = p_usuario), false)
$$;

-- Convierte un perfil recién creado en invitado: solo lectura con costos en todos los proyectos.
create or replace function interno.convertir_en_invitado(p_usuario uuid)
returns void
language sql security definer set search_path = ''
as $$
  update public.perfiles set es_invitado = true, nombre = 'Invitado' where id = p_usuario;
  insert into public.proyecto_miembros (proyecto_id, usuario_id, rol, ver_costos, exportar)
  select pr.id, p_usuario, 'lectura', true, true from public.proyectos pr
  on conflict (proyecto_id, usuario_id) do nothing;
$$;

create or replace function interno.crear_perfil()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.perfiles (id, nombre, correo)
  values (
    new.id,
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'nombre'), ''), split_part(new.email, '@', 1)),
    new.email);
  -- app_metadata solo lo escribe el servidor (clave service_role): nadie se marca invitado solo.
  if new.raw_app_meta_data ->> 'invitado' = 'true' then
    perform interno.convertir_en_invitado(new.id);
  end if;
  return new;
end;
$$;

-- Auth guarda app_metadata en un segundo paso (update), después de crear el usuario.
create or replace function interno.marcar_invitado()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.raw_app_meta_data ->> 'invitado' = 'true'
     and coalesce(old.raw_app_meta_data ->> 'invitado', '') <> 'true' then
    perform interno.convertir_en_invitado(new.id);
  end if;
  return new;
end;
$$;

create trigger al_marcar_invitado
  after update of raw_app_meta_data on auth.users
  for each row execute function interno.marcar_invitado();

-- Borra los invitados de más de 24 horas (los llama entrar-invitado con service_role,
-- que después borra esos usuarios de Auth). Devuelve los usuarios a borrar.
create or replace function public.limpiar_invitados()
returns setof uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_id uuid;
begin
  for v_id in
    select p.id from public.perfiles p
    where p.es_invitado and p.creado_en < now() - interval '24 hours'
    order by p.creado_en
    limit 50
  loop
    begin
      delete from public.proyecto_miembros where usuario_id = v_id;
      delete from public.perfiles where id = v_id;
      return next v_id;
    exception when foreign_key_violation then
      null; -- Si dejó algún rastro que lo referencia, se conserva.
    end;
  end loop;
end;
$$;
revoke all on function public.limpiar_invitados() from public, anon, authenticated;
grant execute on function public.limpiar_invitados() to service_role;

-- Los invitados solo se ven a sí mismos: no aparecen en equipos ni en nombres.
create policy perfiles_ocultar_invitados on public.perfiles as restrictive for select to authenticated
  using (id = (select auth.uid()) or not es_invitado);
create policy miembros_ocultar_invitados on public.proyecto_miembros as restrictive for select to authenticated
  using (usuario_id = (select auth.uid()) or not interno.es_invitado(usuario_id));
-- Ni sugerencias ni cambios de nombre desde una cuenta de invitado.
create policy sugerencias_sin_invitados on public.sugerencias as restrictive for insert to authenticated
  with check (not interno.es_invitado((select auth.uid())));
create policy perfiles_invitado_no_edita on public.perfiles as restrictive for update to authenticated
  using (not es_invitado);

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
    where not p.es_invitado
    order by p.nombre;
end;
$$;

-- -----------------------------------------------------------------------------
-- 3. Clave de envío contra movimientos duplicados
-- -----------------------------------------------------------------------------
alter table public.movimientos add column clave_envio uuid;
comment on column public.movimientos.clave_envio is
  'Clave que la app genera por formulario (cabecera x-clave-envio). Evita registrar dos veces el mismo envío.';
create unique index movimientos_clave_envio on public.movimientos (clave_envio) where clave_envio is not null;

create or replace function interno.movimiento_clave_envio()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_clave uuid;
  v_numero bigint;
begin
  v_clave := interno.uuid_o_nulo(
    coalesce(nullif(current_setting('request.headers', true), ''), '{}')::jsonb ->> 'x-clave-envio');
  if v_clave is null then
    return new;
  end if;
  -- Un mismo envío puede crear varios movimientos (un traslado, por ejemplo):
  -- la clave se guarda solo en el primero de esa misma llamada.
  if current_setting('inventario.clave_envio', true) = v_clave::text || '@' || statement_timestamp()::text then
    return new;
  end if;
  select m.numero into v_numero from public.movimientos m where m.clave_envio = v_clave;
  if found then
    raise exception 'Este registro ya se había guardado (movimiento N.º %). Revisa el historial antes de volver a registrarlo.', v_numero;
  end if;
  new.clave_envio := v_clave;
  perform set_config('inventario.clave_envio', v_clave::text || '@' || statement_timestamp()::text, true);
  return new;
end;
$$;

create trigger movimiento_clave_envio
  before insert on public.movimientos
  for each row execute function interno.movimiento_clave_envio();

-- -----------------------------------------------------------------------------
-- 4. Materiales repetidos en un mismo registro
-- -----------------------------------------------------------------------------
create or replace function interno.validar_lineas(p_lineas jsonb)
returns void
language plpgsql volatile set search_path = ''
as $$
declare
  v_repetido text;
begin
  if p_lineas is null or jsonb_typeof(p_lineas) <> 'array' or jsonb_array_length(p_lineas) = 0 then
    raise exception 'Agrega al menos un material';
  end if;
  if jsonb_array_length(p_lineas) > 200 then
    raise exception 'Máximo 200 materiales por registro';
  end if;
  -- Mismo material y unidad dos veces en salidas, devoluciones, traslados y ajustes.
  -- Las líneas con costo (entradas y carga inicial) copian una factura o una hoja, que
  -- pueden traer el mismo material en dos renglones: esas no se revisan.
  select coalesce(m.descripcion, l ->> 'material_id') into v_repetido
  from jsonb_array_elements(p_lineas) l
  left join public.materiales m on m.id = interno.uuid_o_nulo(l ->> 'material_id')
  where l ->> 'costo_unitario' is null
  group by l ->> 'material_id', l ->> 'unidad', l ->> 'requisicion_linea_id', m.descripcion
  having count(*) > 1
  limit 1;
  if v_repetido is not null then
    raise exception 'El material «%» está dos veces en la lista. Junta las cantidades en una sola línea.', v_repetido;
  end if;
end;
$$;
