-- =============================================================================
-- Migración 2 de 5 · Funciones de acceso, triggers de integridad y auditoría,
-- políticas RLS y privilegios.
-- Las funciones auxiliares viven en el esquema "interno", que la API de
-- Supabase no expone: se pueden usar dentro de las políticas, pero nadie las
-- puede llamar directamente desde la app.
-- =============================================================================

grant usage on schema interno to authenticated;

-- -----------------------------------------------------------------------------
-- Funciones de acceso
-- -----------------------------------------------------------------------------
create or replace function interno.usuario_activo()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce((select p.activo from public.perfiles p where p.id = auth.uid()), false)
$$;

-- Administrador activo. Si el administrador activó la verificación en dos pasos,
-- sus poderes de administrador solo valen en una sesión verificada (aal2).
create or replace function interno.es_admin()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
           select 1 from public.perfiles p
           where p.id = auth.uid() and p.activo and p.es_admin)
         and (
           not exists (
             select 1 from auth.mfa_factors f
             where f.user_id = auth.uid() and f.status = 'verified')
           or coalesce(auth.jwt() ->> 'aal', '') = 'aal2')
$$;

-- Proyectos que el usuario puede ver (todos si es administrador).
create or replace function interno.mis_proyectos()
returns setof uuid
language sql stable security definer set search_path = ''
as $$
  select pr.id from public.proyectos pr where interno.es_admin()
  union
  select m.proyecto_id
  from public.proyecto_miembros m
  join public.perfiles pf on pf.id = m.usuario_id and pf.activo
  where m.usuario_id = auth.uid()
$$;

-- Proyectos en los que el usuario puede ver costos.
create or replace function interno.mis_proyectos_costos()
returns setof uuid
language sql stable security definer set search_path = ''
as $$
  select pr.id from public.proyectos pr where interno.es_admin()
  union
  select m.proyecto_id
  from public.proyecto_miembros m
  join public.perfiles pf on pf.id = m.usuario_id and pf.activo
  where m.usuario_id = auth.uid() and m.ver_costos
$$;

create or replace function interno.tiene_rol(p_proyecto uuid, p_roles public.rol_proyecto[])
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1
    from public.proyecto_miembros m
    join public.perfiles pf on pf.id = m.usuario_id and pf.activo
    where m.proyecto_id = p_proyecto and m.usuario_id = auth.uid() and m.rol = any (p_roles))
$$;

-- Rol del usuario en cualquier proyecto (para el catálogo, que es común).
create or replace function interno.tiene_rol_en_alguno(p_roles public.rol_proyecto[])
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1
    from public.proyecto_miembros m
    join public.perfiles pf on pf.id = m.usuario_id and pf.activo
    join public.proyectos pr on pr.id = m.proyecto_id and pr.estado = 'activo'
    where m.usuario_id = auth.uid() and m.rol = any (p_roles))
$$;

-- Permisos activables: ver_costos, compras_urgentes, ajustes, aprobar_requisiciones, exportar.
create or replace function interno.tiene_permiso(p_proyecto uuid, p_permiso text)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1
    from public.proyecto_miembros m
    join public.perfiles pf on pf.id = m.usuario_id and pf.activo
    where m.proyecto_id = p_proyecto and m.usuario_id = auth.uid()
      and case p_permiso
            when 'ver_costos' then m.ver_costos
            when 'compras_urgentes' then m.compras_urgentes
            when 'ajustes' then m.ajustes
            when 'aprobar_requisiciones' then m.aprobar_requisiciones
            when 'exportar' then m.exportar
            else false
          end)
$$;

create or replace function interno.puede_ver_costos(p_proyecto uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select interno.es_admin() or interno.tiene_permiso(p_proyecto, 'ver_costos')
$$;

-- Precios de lista de proveedores: Compras o quien vea costos en algún proyecto.
create or replace function interno.ve_precios_referencia()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select interno.es_admin()
      or exists (
        select 1
        from public.proyecto_miembros m
        join public.perfiles pf on pf.id = m.usuario_id and pf.activo
        where m.usuario_id = auth.uid() and (m.ver_costos or m.rol = 'compras'))
$$;

create or replace function interno.uuid_o_nulo(p_texto text)
returns uuid
language plpgsql immutable set search_path = ''
as $$
begin
  return p_texto::uuid;
exception when others then
  return null;
end;
$$;

-- Lanza un error si la condición no se cumple. 42501 = sin permiso (HTTP 403).
create or replace function interno.exigir(p_condicion boolean, p_mensaje text, p_codigo text default 'P0001')
returns void
language plpgsql volatile set search_path = ''
as $$
begin
  if p_condicion is distinct from true then
    raise exception using message = p_mensaje, errcode = p_codigo;
  end if;
end;
$$;

-- Verifica usuario activo y proyecto activo. Bloquea la fila del proyecto en modo
-- compartido para que nadie lo archive mientras se registra un movimiento.
create or replace function interno.exigir_proyecto_activo(p_proyecto uuid)
returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_estado public.estado_proyecto;
begin
  perform interno.exigir(interno.usuario_activo(), 'Tu usuario está desactivado', '42501');
  select estado into v_estado from public.proyectos where id = p_proyecto for share;
  perform interno.exigir(v_estado is not null, 'El proyecto no existe');
  perform interno.exigir(p_proyecto in (select interno.mis_proyectos()), 'No tienes acceso a este proyecto', '42501');
  perform interno.exigir(v_estado = 'activo', 'El proyecto está archivado: solo se puede consultar');
end;
$$;

-- -----------------------------------------------------------------------------
-- Perfil automático al crear un usuario en Auth
-- -----------------------------------------------------------------------------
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
  return new;
end;
$$;

create trigger al_crear_usuario
  after insert on auth.users
  for each row execute function interno.crear_perfil();

-- -----------------------------------------------------------------------------
-- Integridad
-- -----------------------------------------------------------------------------

-- Registros que nunca se modifican ni se borran.
create or replace function interno.inmutable()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  raise exception using
    message = format('Los registros de %s no se pueden modificar ni borrar. Corrige con un ajuste o una reversión.', tg_table_name),
    errcode = '42501';
end;
$$;

do $$
declare
  t text;
begin
  foreach t in array array[
    'movimientos', 'movimiento_lineas', 'movimiento_lineas_costo', 'valorizaciones',
    'revisiones_entrada', 'compra_urgente_lineas', 'requisicion_precios',
    'prestamos', 'devoluciones', 'herramienta_cambios', 'bitacora']
  loop
    execute format(
      'create trigger inmutable before update or delete on public.%I
         for each row execute function interno.inmutable()', t);
    execute format(
      'create trigger inmutable_truncate before truncate on public.%I
         for each statement execute function interno.inmutable()', t);
  end loop;
end;
$$;

-- Líneas de requisición: completa proyecto, factor y cantidad base, y solo
-- permite cambios mientras la requisición está en borrador.
create or replace function interno.preparar_linea_requisicion()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_req public.requisiciones;
begin
  select * into v_req from public.requisiciones where id = coalesce(new.requisicion_id, old.requisicion_id);
  if tg_op = 'DELETE' then
    -- El borrado en cascada de una requisición en borrador también pasa por aquí.
    if v_req.id is not null and v_req.estado <> 'borrador' then
      raise exception 'Solo se pueden quitar líneas de una requisición en borrador';
    end if;
    return old;
  end if;
  if v_req.estado <> 'borrador' then
    -- Fuera de borrador solo cambia la cantidad comprada, y eso lo hace la
    -- función marcar_requisicion_comprada (la app no tiene permiso sobre esa columna).
    if tg_op = 'UPDATE'
       and new.material_id = old.material_id and new.cantidad = old.cantidad
       and new.unidad = old.unidad and new.notas is not distinct from old.notas then
      return new;
    end if;
    raise exception 'Solo se pueden cambiar líneas de una requisición en borrador';
  end if;
  if tg_op = 'UPDATE' and new.requisicion_id <> old.requisicion_id then
    raise exception 'No se puede mover una línea a otra requisición';
  end if;
  new.proyecto_id := v_req.proyecto_id;
  new.factor := interno.factor(new.material_id, new.unidad);
  new.cantidad_base := round(new.cantidad * new.factor, 4);
  return new;
end;
$$;

-- Factor de conversión de una unidad a la unidad base del material.
create or replace function interno.factor(p_material uuid, p_unidad text)
returns numeric
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_base text;
  v_factor numeric;
begin
  select unidad_base into v_base from public.materiales where id = p_material and activo;
  if v_base is null then
    raise exception 'El material no existe o está inactivo';
  end if;
  if p_unidad = v_base then
    return 1;
  end if;
  select factor into v_factor from public.material_unidades
  where material_id = p_material and unidad = p_unidad;
  if v_factor is null then
    raise exception 'La unidad "%" no está configurada para este material', p_unidad;
  end if;
  return v_factor;
end;
$$;

create trigger preparar_linea
  before insert or update or delete on public.requisicion_lineas
  for each row execute function interno.preparar_linea_requisicion();

-- El encargado de bodega debe ser bodeguero o residente del proyecto.
create or replace function interno.validar_encargado()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.encargado_bodega_id is not null and not exists (
    select 1 from public.proyecto_miembros
    where proyecto_id = new.id and usuario_id = new.encargado_bodega_id
      and rol in ('bodeguero', 'residente'))
  then
    raise exception 'El encargado de bodega debe estar asignado al proyecto como bodeguero o residente';
  end if;
  return new;
end;
$$;

create trigger validar_encargado
  before insert or update of encargado_bodega_id on public.proyectos
  for each row execute function interno.validar_encargado();

-- -----------------------------------------------------------------------------
-- Auditoría
-- -----------------------------------------------------------------------------
create or replace function interno.dispositivo()
returns text
language plpgsql stable set search_path = ''
as $$
begin
  return left(nullif(current_setting('request.headers', true), '')::jsonb ->> 'user-agent', 300);
exception when others then
  return null;
end;
$$;

create or replace function interno.auditar()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_fila jsonb;
  v_antes jsonb;
  v_despues jsonb;
begin
  if tg_op in ('UPDATE', 'DELETE') then v_antes := to_jsonb(old); end if;
  if tg_op in ('INSERT', 'UPDATE') then v_despues := to_jsonb(new); end if;
  v_fila := coalesce(v_despues, v_antes);
  insert into public.bitacora (usuario_id, accion, tabla, registro_id, proyecto_id, antes, despues, dispositivo)
  values (
    auth.uid(),
    tg_op,
    tg_table_name,
    coalesce(
      v_fila ->> 'id',
      v_fila ->> 'linea_id',
      v_fila ->> 'movimiento_id',
      (v_fila ->> 'proyecto_id') || coalesce(':' || (v_fila ->> 'usuario_id'), '')),
    case when tg_table_name = 'proyectos' then (v_fila ->> 'id')::uuid
         else interno.uuid_o_nulo(v_fila ->> 'proyecto_id') end,
    v_antes,
    v_despues,
    interno.dispositivo());
  return null;
end;
$$;

-- Se auditan las tablas que cambian y los encabezados de lo que se registra.
-- Las líneas de movimientos no se duplican: ya son inmutables y van ligadas a su encabezado.
do $$
declare
  t text;
begin
  foreach t in array array[
    'perfiles', 'proyectos', 'presupuestos', 'proyecto_miembros',
    'unidades', 'materiales', 'material_unidades', 'proveedores', 'material_proveedores',
    'requisiciones', 'requisicion_lineas', 'requisicion_precios',
    'compras_urgentes', 'movimientos', 'valorizaciones', 'revisiones_entrada',
    'herramientas', 'prestamos', 'devoluciones', 'herramienta_cambios']
  loop
    execute format(
      'create trigger auditar after insert or update or delete on public.%I
         for each row execute function interno.auditar()', t);
  end loop;
end;
$$;

-- -----------------------------------------------------------------------------
-- Privilegios base: anon no ve nada; authenticated solo lee, salvo lo indicado.
-- Todas las escrituras de stock pasan por funciones (migración 3).
-- -----------------------------------------------------------------------------
revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
grant select on all tables in schema public to authenticated;
grant usage on all sequences in schema public to authenticated;

-- Escrituras directas permitidas (y filtradas por RLS):
grant insert (codigo, nombre, cliente, ubicacion, encargado_bodega_id, fecha_inicio, fecha_fin)
  on public.proyectos to authenticated;
grant update (codigo, nombre, cliente, ubicacion, encargado_bodega_id, fecha_inicio, fecha_fin)
  on public.proyectos to authenticated;
grant insert, update, delete on public.presupuestos to authenticated;
grant insert, update, delete on public.proyecto_miembros to authenticated;
grant update (nombre, telefono) on public.perfiles to authenticated;

grant insert, update on public.unidades to authenticated;
grant insert (codigo, descripcion, categoria, especificacion, unidad_base, stock_minimo)
  on public.materiales to authenticated;
grant update (codigo, descripcion, categoria, especificacion, unidad_base, stock_minimo, activo)
  on public.materiales to authenticated;
grant insert, update, delete on public.material_unidades to authenticated;
grant insert (nombre, tipo, nit, nrc, contacto, telefono, correo) on public.proveedores to authenticated;
grant update (nombre, tipo, nit, nrc, contacto, telefono, correo, activo) on public.proveedores to authenticated;
grant insert, update, delete on public.material_proveedores to authenticated;

grant insert (proyecto_id, titulo, necesaria_para, notas) on public.requisiciones to authenticated;
grant update (titulo, necesaria_para, notas) on public.requisiciones to authenticated;
grant delete on public.requisiciones to authenticated;
grant insert (requisicion_id, material_id, cantidad, unidad, notas) on public.requisicion_lineas to authenticated;
grant update (material_id, cantidad, unidad, notas) on public.requisicion_lineas to authenticated;
grant delete on public.requisicion_lineas to authenticated;

grant insert (codigo, nombre, marca, modelo, serie, valor_referencia, proyecto_id, foto_ruta, notas)
  on public.herramientas to authenticated;
grant update (nombre, marca, modelo, serie, valor_referencia, foto_ruta, notas)
  on public.herramientas to authenticated;

-- -----------------------------------------------------------------------------
-- Row Level Security
-- -----------------------------------------------------------------------------
do $$
declare
  t text;
begin
  for t in select tablename from pg_tables where schemaname = 'public'
  loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end;
$$;

-- perfiles: cualquier usuario activo ve los nombres; cada quien edita su nombre y teléfono.
create policy perfiles_leer on public.perfiles for select to authenticated
  using (interno.usuario_activo());
create policy perfiles_editar_propio on public.perfiles for update to authenticated
  using (id = auth.uid() and interno.usuario_activo())
  with check (id = auth.uid());

-- proyectos
create policy proyectos_leer on public.proyectos for select to authenticated
  using (id in (select interno.mis_proyectos()));
create policy proyectos_crear on public.proyectos for insert to authenticated
  with check (interno.es_admin());
create policy proyectos_editar on public.proyectos for update to authenticated
  using (interno.es_admin()) with check (interno.es_admin());

-- presupuestos
create policy presupuestos_leer on public.presupuestos for select to authenticated
  using (proyecto_id in (select interno.mis_proyectos_costos()));
create policy presupuestos_admin on public.presupuestos for all to authenticated
  using (interno.es_admin()) with check (interno.es_admin());

-- proyecto_miembros: el equipo de un proyecto se ve entre sí; solo el admin asigna.
create policy miembros_leer on public.proyecto_miembros for select to authenticated
  using (proyecto_id in (select interno.mis_proyectos()));
create policy miembros_admin on public.proyecto_miembros for all to authenticated
  using (interno.es_admin()) with check (interno.es_admin());

-- Catálogo común: lo leen todos los usuarios activos.
create policy unidades_leer on public.unidades for select to authenticated
  using (interno.usuario_activo());
create policy unidades_admin on public.unidades for all to authenticated
  using (interno.es_admin()) with check (interno.es_admin());

create policy materiales_leer on public.materiales for select to authenticated
  using (interno.usuario_activo());
create policy materiales_crear on public.materiales for insert to authenticated
  with check (interno.es_admin()
    or interno.tiene_rol_en_alguno(array['compras', 'gerente', 'bodeguero', 'residente']::public.rol_proyecto[]));
create policy materiales_editar on public.materiales for update to authenticated
  using (interno.es_admin() or interno.tiene_rol_en_alguno(array['compras']::public.rol_proyecto[]))
  with check (true);

create policy material_unidades_leer on public.material_unidades for select to authenticated
  using (interno.usuario_activo());
create policy material_unidades_escribir on public.material_unidades for all to authenticated
  using (interno.es_admin() or interno.tiene_rol_en_alguno(array['compras']::public.rol_proyecto[]))
  with check (interno.es_admin() or interno.tiene_rol_en_alguno(array['compras']::public.rol_proyecto[]));
-- Al crear un material nuevo, bodega también puede definir sus unidades alternas.
create policy material_unidades_crear_bodega on public.material_unidades for insert to authenticated
  with check (interno.tiene_rol_en_alguno(array['gerente', 'bodeguero', 'residente']::public.rol_proyecto[]));

create policy proveedores_leer on public.proveedores for select to authenticated
  using (interno.usuario_activo());
create policy proveedores_crear on public.proveedores for insert to authenticated
  with check (interno.es_admin()
    or interno.tiene_rol_en_alguno(array['compras', 'gerente', 'bodeguero', 'residente']::public.rol_proyecto[]));
create policy proveedores_editar on public.proveedores for update to authenticated
  using (interno.es_admin() or interno.tiene_rol_en_alguno(array['compras']::public.rol_proyecto[]))
  with check (true);

create policy material_proveedores_leer on public.material_proveedores for select to authenticated
  using (interno.ve_precios_referencia());
create policy material_proveedores_escribir on public.material_proveedores for all to authenticated
  using (interno.es_admin() or interno.tiene_rol_en_alguno(array['compras']::public.rol_proyecto[]))
  with check (interno.es_admin() or interno.tiene_rol_en_alguno(array['compras']::public.rol_proyecto[]));

-- requisiciones: las crea el residente o supervisor; se editan solo en borrador
-- y solo por su autor. Los cambios de estado van por funciones.
create policy requisiciones_leer on public.requisiciones for select to authenticated
  using (proyecto_id in (select interno.mis_proyectos()));
create policy requisiciones_crear on public.requisiciones for insert to authenticated
  with check (
    interno.tiene_rol(proyecto_id, array['residente']::public.rol_proyecto[])
    and exists (select 1 from public.proyectos p where p.id = proyecto_id and p.estado = 'activo'));
create policy requisiciones_editar on public.requisiciones for update to authenticated
  using (creado_por = auth.uid() and estado = 'borrador' and interno.usuario_activo())
  with check (creado_por = auth.uid() and estado = 'borrador');
create policy requisiciones_borrar on public.requisiciones for delete to authenticated
  using (creado_por = auth.uid() and estado = 'borrador' and interno.usuario_activo());

create policy requisicion_lineas_leer on public.requisicion_lineas for select to authenticated
  using (proyecto_id in (select interno.mis_proyectos()));
create policy requisicion_lineas_escribir on public.requisicion_lineas for all to authenticated
  using (exists (
    select 1 from public.requisiciones r
    where r.id = requisicion_id and r.creado_por = auth.uid() and r.estado = 'borrador')
    and interno.usuario_activo())
  with check (exists (
    select 1 from public.requisiciones r
    where r.id = requisicion_id and r.creado_por = auth.uid() and r.estado = 'borrador'));

create policy requisicion_precios_leer on public.requisicion_precios for select to authenticated
  using (proyecto_id in (select interno.mis_proyectos_costos()));

-- Compras urgentes: el encabezado lo ve todo el proyecto; el detalle con costos,
-- quien compró, bodega, gerencia, compras o quien ve costos.
create policy compras_urgentes_leer on public.compras_urgentes for select to authenticated
  using (proyecto_id in (select interno.mis_proyectos()));
create policy compra_urgente_lineas_leer on public.compra_urgente_lineas for select to authenticated
  using (
    proyecto_id in (select interno.mis_proyectos_costos())
    or interno.tiene_rol(proyecto_id, array['bodeguero', 'residente', 'gerente', 'compras']::public.rol_proyecto[])
    or exists (
      select 1 from public.compras_urgentes c
      where c.id = compra_id and c.comprado_por = auth.uid() and interno.usuario_activo()));

-- Movimientos y saldos: cantidades para todo el proyecto; costos solo con permiso.
create policy movimientos_leer on public.movimientos for select to authenticated
  using (proyecto_id in (select interno.mis_proyectos()));
create policy movimiento_lineas_leer on public.movimiento_lineas for select to authenticated
  using (proyecto_id in (select interno.mis_proyectos()));
create policy movimiento_lineas_costo_leer on public.movimiento_lineas_costo for select to authenticated
  using (proyecto_id in (select interno.mis_proyectos_costos()));
create policy saldos_leer on public.saldos for select to authenticated
  using (proyecto_id in (select interno.mis_proyectos()));
create policy saldos_costo_leer on public.saldos_costo for select to authenticated
  using (proyecto_id in (select interno.mis_proyectos_costos()));
create policy valorizaciones_leer on public.valorizaciones for select to authenticated
  using (proyecto_id in (select interno.mis_proyectos_costos()));
create policy revisiones_leer on public.revisiones_entrada for select to authenticated
  using (proyecto_id in (select interno.mis_proyectos()));

-- Herramientas: las de mis proyectos; las que están en la bodega de la empresa
-- (sin proyecto) las ve el admin y el personal de bodega o gerencia.
create policy herramientas_leer on public.herramientas for select to authenticated
  using (
    proyecto_id in (select interno.mis_proyectos())
    or (proyecto_id is null and (
      interno.es_admin()
      or interno.tiene_rol_en_alguno(array['gerente', 'bodeguero', 'residente']::public.rol_proyecto[]))));
create policy herramientas_crear on public.herramientas for insert to authenticated
  with check (
    interno.es_admin()
    or (proyecto_id is not null
        and interno.tiene_rol(proyecto_id, array['gerente', 'bodeguero', 'residente']::public.rol_proyecto[])));
create policy herramientas_editar on public.herramientas for update to authenticated
  using (
    interno.es_admin()
    or (proyecto_id is not null
        and interno.tiene_rol(proyecto_id, array['gerente', 'bodeguero', 'residente']::public.rol_proyecto[])))
  with check (true);

create policy prestamos_leer on public.prestamos for select to authenticated
  using (proyecto_id in (select interno.mis_proyectos()));
create policy devoluciones_leer on public.devoluciones for select to authenticated
  using (proyecto_id in (select interno.mis_proyectos()));
create policy herramienta_cambios_leer on public.herramienta_cambios for select to authenticated
  using (
    interno.es_admin()
    or de_proyecto_id in (select interno.mis_proyectos())
    or a_proyecto_id in (select interno.mis_proyectos()));

-- Bitácora: el admin ve todo; el gerente, lo de sus proyectos.
create policy bitacora_leer on public.bitacora for select to authenticated
  using (
    interno.es_admin()
    or (proyecto_id is not null
        and interno.tiene_rol(proyecto_id, array['gerente']::public.rol_proyecto[])));

-- Funciones internas: solo authenticated puede ejecutarlas (se usan en políticas).
revoke all on all functions in schema interno from public;
grant execute on all functions in schema interno to authenticated;
