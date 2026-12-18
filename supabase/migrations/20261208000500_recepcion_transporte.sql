-- Fase 4 · Recolección, recepción y diferencias con la orden de compra.
alter table public.proyecto_miembros add constraint transporte_sin_permisos
  check (rol <> 'transporte' or not (ver_costos or compras_urgentes or ajustes or aprobar_requisiciones or exportar));

alter table public.material_proveedores add column descripcion_proveedor text;

create table public.recolecciones (
  id uuid primary key default gen_random_uuid(),
  requisicion_id uuid not null references public.requisiciones (id),
  proyecto_id uuid not null references public.proyectos (id),
  recogido_por uuid not null default auth.uid() references public.perfiles (id),
  recogido_en timestamptz not null default now(),
  notas text,
  foto_ruta text check (foto_ruta like proyecto_id::text || '/%')
);
create index recolecciones_requisicion_idx on public.recolecciones (requisicion_id, recogido_en desc, id);

create table public.entrada_diferencias (
  id uuid primary key default gen_random_uuid(),
  movimiento_id uuid not null references public.movimientos (id),
  proyecto_id uuid not null references public.proyectos (id),
  requisicion_linea_id uuid references public.requisicion_lineas (id),
  material_id uuid not null references public.materiales (id),
  tipo text not null check (tipo in ('faltante', 'sobrante', 'danado', 'material_distinto', 'otro')),
  cantidad_pedida_base numeric(14, 4) not null check (cantidad_pedida_base >= 0),
  cantidad_recibida_base numeric(14, 4) not null check (cantidad_recibida_base >= 0),
  descripcion_hoja text,
  nota text,
  creado_por uuid not null default auth.uid() references public.perfiles (id),
  creado_en timestamptz not null default now()
);
create index entrada_diferencias_movimiento_idx on public.entrada_diferencias (movimiento_id);

alter table public.recolecciones enable row level security;
alter table public.entrada_diferencias enable row level security;
revoke all on public.recolecciones, public.entrada_diferencias from public, anon, authenticated, service_role;
grant select on public.recolecciones, public.entrada_diferencias to authenticated;

create policy recolecciones_leer on public.recolecciones for select to authenticated
  using (proyecto_id in (select interno.mis_proyectos()));
create policy entrada_diferencias_leer on public.entrada_diferencias for select to authenticated
  using (exists (select 1 from public.movimientos m where m.id = movimiento_id));

-- Transporte consulta la operación mediante «Por recoger». La pertenencia al
-- proyecto no le abre los listados operativos ni sus eventos de Realtime.
do $$
declare
  v_tabla text;
begin
  foreach v_tabla in array array[
    'requisiciones', 'requisicion_lineas', 'movimientos', 'movimiento_lineas',
    'saldos', 'compras_urgentes', 'herramientas', 'prestamos', 'devoluciones',
    'revisiones_entrada', 'solicitudes_herramienta', 'frentes', 'partidas', 'movimiento_partida'
  ]
  loop
    execute format(
      'create policy transporte_consulta_limitada on public.%I as restrictive for select to authenticated
       using (interno.es_admin() or not interno.tiene_rol(proyecto_id, array[''transporte'']::public.rol_proyecto[]))',
      v_tabla);
  end loop;
end;
$$;

alter policy herramienta_cambios_leer on public.herramienta_cambios
  using (
    interno.es_admin()
    or (de_proyecto_id in (select interno.mis_proyectos())
        and not interno.tiene_rol(de_proyecto_id, array['transporte']::public.rol_proyecto[]))
    or (a_proyecto_id in (select interno.mis_proyectos())
        and not interno.tiene_rol(a_proyecto_id, array['transporte']::public.rol_proyecto[]))
  );

-- Estas consultas usan security definer y deben aplicar la restricción
-- también en su propia validación de acceso.
create or replace function public.resumen_cierre(p_proyecto uuid)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform interno.exigir(
    interno.es_admin() or (p_proyecto in (select interno.mis_proyectos())
      and not interno.tiene_rol(p_proyecto, array['transporte']::public.rol_proyecto[])),
    'No tienes acceso a este proyecto', '42501');

  return jsonb_build_object(
    'materiales_con_existencia',
      (select count(*) from public.saldos where proyecto_id = p_proyecto and cantidad > 0),
    'herramientas_asignadas',
      (select count(*) from public.herramientas where proyecto_id = p_proyecto),
    'herramientas_prestadas',
      (select count(*) from public.herramientas where proyecto_id = p_proyecto and estado = 'prestada'),
    'compras_pendientes',
      (select count(*) from public.compras_urgentes where proyecto_id = p_proyecto and estado = 'pendiente'),
    'entradas_sin_revisar',
      (select count(*) from public.movimientos m
       where m.proyecto_id = p_proyecto and m.requiere_revision
         and not exists (select 1 from public.revisiones_entrada r where r.movimiento_id = m.id)
         and not exists (select 1 from public.movimientos x where x.movimiento_revertido_id = m.id)),
    'requisiciones_abiertas',
      (select count(*) from public.requisiciones
       where proyecto_id = p_proyecto and estado in ('borrador', 'enviada', 'aprobada', 'comprada')),
    'lineas_costo_estimado',
      (select count(*) from public.movimiento_lineas_costo c
       join public.movimiento_lineas l on l.id = c.linea_id
       join public.movimientos m on m.id = l.movimiento_id
       where c.proyecto_id = p_proyecto and c.costo_estimado
         and m.tipo in ('entrada', 'carga_inicial')
         and not exists (select 1 from public.valorizaciones v where v.linea_id = c.linea_id)
         and not exists (select 1 from public.movimientos x where x.movimiento_revertido_id = m.id)),
    'solicitudes_pendientes',
      (select count(*) from public.solicitudes_herramienta where proyecto_id = p_proyecto and estado = 'pendiente')
  );
end;
$$;

create or replace function public.estado_frentes(p_proyecto uuid)
returns table (
  frente_id uuid, frente text, tipo text, orden integer, activo boolean,
  material_id uuid, codigo text, descripcion text, unidad_base text,
  pedido_base numeric, salido_base numeric, pendiente_base numeric)
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform interno.exigir(
    interno.es_admin() or (p_proyecto in (select interno.mis_proyectos())
      and not interno.tiene_rol(p_proyecto, array['transporte']::public.rol_proyecto[])),
    'No tienes acceso a este proyecto', '42501');

  return query
  with cantidades as (
    select rl.frente_id, rl.material_id, sum(rl.cantidad_base) as pedido, 0::numeric as salido
    from public.requisiciones r
    join public.requisicion_lineas rl on rl.requisicion_id = r.id
    where r.proyecto_id = p_proyecto and r.estado in ('aprobada', 'comprada', 'recibida')
      and rl.frente_id is not null
    group by rl.frente_id, rl.material_id

    union all

    -- El kardex identifica el concepto original de una reversión y conserva el signo del delta.
    select m.frente_id, l.material_id, 0::numeric, -sum(l.delta_base)
    from public.movimientos m
    join public.v_lineas_movimiento l on l.movimiento_id = m.id
    where m.proyecto_id = p_proyecto and m.frente_id is not null and l.concepto in ('salida', 'devolucion')
    group by m.frente_id, l.material_id
  ), totales as (
    select c.frente_id, c.material_id, sum(c.pedido) as pedido, sum(c.salido) as salido
    from cantidades c
    group by c.frente_id, c.material_id
  )
  select f.id, f.nombre, f.tipo, f.orden, f.activo,
         m.id, m.codigo, m.descripcion, m.unidad_base,
         coalesce(t.pedido, 0), coalesce(t.salido, 0), coalesce(t.pedido - t.salido, 0)
  from public.frentes f
  left join totales t on t.frente_id = f.id
  left join public.materiales m on m.id = t.material_id
  where f.proyecto_id = p_proyecto
  order by f.orden, f.nombre, f.id, m.codigo, m.id;
end;
$$;

alter policy comprobantes_leer on storage.objects
  using (
    bucket_id = 'comprobantes'
    and interno.uuid_o_nulo((storage.foldername(name))[1]) in (select interno.mis_proyectos())
    and (
      interno.es_admin()
      or not interno.tiene_rol(interno.uuid_o_nulo((storage.foldername(name))[1]), array['transporte']::public.rol_proyecto[])
      or (storage.foldername(name))[2] = 'recolecciones'
    )
  );

-- Transporte puede adjuntar hojas de entrega en su propia carpeta del bucket.
create policy comprobantes_subir_recoleccion on storage.objects for insert to authenticated
  with check (
    bucket_id = 'comprobantes'
    and (storage.foldername(name))[2] = 'recolecciones'
    and exists (
      select 1 from public.proyectos p
      where p.id = interno.uuid_o_nulo((storage.foldername(name))[1]) and p.estado = 'activo'
        and interno.tiene_rol(p.id, array['transporte']::public.rol_proyecto[])
    )
  );

create function interno.proyecto_de_recoleccion()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  select r.proyecto_id into new.proyecto_id
  from public.requisiciones r where r.id = new.requisicion_id;
  return new;
end;
$$;
revoke all on function interno.proyecto_de_recoleccion() from public, anon, authenticated, service_role;

create trigger proyecto_de_recoleccion before insert or update of requisicion_id on public.recolecciones
  for each row execute function interno.proyecto_de_recoleccion();

create trigger auditar after insert or update or delete on public.recolecciones
  for each row execute function interno.auditar();
create trigger auditar after insert or update or delete on public.entrada_diferencias
  for each row execute function interno.auditar();

create function public.registrar_recoleccion(
  p_requisicion uuid, p_notas text default null, p_foto_ruta text default null)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_proyecto uuid;
  v_estado public.estado_requisicion;
  v_id uuid;
begin
  select r.proyecto_id into v_proyecto from public.requisiciones r where r.id = p_requisicion;
  perform interno.exigir(v_proyecto is not null, 'La requisición no existe');
  perform interno.exigir_proyecto_activo(v_proyecto);
  perform interno.exigir(
    interno.es_admin() or interno.tiene_rol(v_proyecto, array['transporte', 'bodeguero', 'residente']::public.rol_proyecto[]),
    'Solo Transporte, Bodega, el residente o el administrador registran recolecciones', '42501');
  select r.estado into v_estado from public.requisiciones r where r.id = p_requisicion for share;
  perform interno.exigir(v_estado = 'comprada', 'Solo se recoge una requisición en estado "comprada"');
  perform interno.exigir(p_foto_ruta is null or p_foto_ruta like v_proyecto::text || '/%',
    'La foto no corresponde a este proyecto');

  insert into public.recolecciones (requisicion_id, notas, foto_ruta)
  values (p_requisicion, nullif(trim(p_notas), ''), p_foto_ruta)
  returning id into v_id;
  return v_id;
end;
$$;

create function interno.descripcion_proveedor(p_material uuid, p_proveedor uuid)
returns text
language sql stable security definer set search_path = ''
as $$
  select nullif(trim(mp.descripcion_proveedor), '')
  from public.material_proveedores mp
  where mp.material_id = p_material and mp.proveedor_id = p_proveedor
  order by mp.fecha_precio desc nulls last, mp.id desc
  limit 1
$$;
revoke all on function interno.descripcion_proveedor(uuid, uuid) from public, anon, authenticated, service_role;

-- La recepción puede resolver los nombres de la hoja incluso para materiales
-- fuera de la OC. Se consulta el proveedor de la OC si ya quedó asignado.
create function public.descripciones_proveedor_oc(
  p_requisicion uuid, p_materiales uuid[], p_proveedor uuid default null)
returns table (material_id uuid, descripcion_proveedor text)
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_req public.requisiciones;
begin
  select * into v_req from public.requisiciones r where r.id = p_requisicion;
  perform interno.exigir(
    v_req.id is not null and (interno.es_admin() or
      interno.tiene_rol(v_req.proyecto_id, array['bodeguero', 'residente']::public.rol_proyecto[])),
    'No tienes acceso a los nombres del proveedor de esta requisición', '42501');
  perform interno.exigir(v_req.estado = 'comprada', 'Solo se consulta el proveedor de una requisición comprada');

  return query
  select m.id, interno.descripcion_proveedor(m.id, coalesce(v_req.proveedor_id, p_proveedor))
  from public.materiales m where m.id = any (p_materiales);
end;
$$;

create function public.por_recoger(p_proyecto uuid)
returns table (
  requisicion_id uuid, numero bigint, titulo text, necesaria_para date, numero_oc text,
  proveedor text, proveedor_telefono text, proveedor_contacto text, transporte text,
  material_codigo text, material_descripcion text, descripcion_proveedor text,
  cantidad_pendiente numeric, unidad text, cantidad_pendiente_base numeric, unidad_base text,
  frente text, ultima_recoleccion_en timestamptz, ultima_recoleccion_por text,
  recogido_sin_recibir boolean
)
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform interno.exigir(
    interno.es_admin() or interno.tiene_rol(p_proyecto,
      array['transporte', 'bodeguero', 'residente', 'compras', 'gerente']::public.rol_proyecto[]),
    'No tienes acceso a la lista de recolección de este proyecto', '42501');

  return query
  select r.id, r.numero, r.titulo, r.necesaria_para, r.numero_oc,
    p.nombre, p.telefono, p.contacto, c.transporte,
    m.codigo, m.descripcion, interno.descripcion_proveedor(m.id, p.id),
    round(pendiente.cantidad / l.factor, 4), l.unidad, pendiente.cantidad, m.unidad_base,
    f.nombre, u.recogido_en, pf.nombre,
    -- Recogido y todavía sin entrada en bodega: la última recolección es posterior
    -- a la última entrada de esta requisición.
    coalesce(u.recogido_en > (
      select max(mv.fecha) from public.movimientos mv
      where mv.requisicion_id = r.id and mv.tipo = 'entrada'), u.recogido_en is not null)
  from public.requisiciones r
  join public.requisicion_lineas l on l.requisicion_id = r.id
  join public.materiales m on m.id = l.material_id
  left join public.proveedores p on p.id = r.proveedor_id
  left join public.cotizaciones c on c.id = r.cotizacion_id and c.elegida
  left join public.frentes f on f.id = l.frente_id
  left join lateral (
    select rec.recogido_en, rec.recogido_por
    from public.recolecciones rec where rec.requisicion_id = r.id
    order by rec.recogido_en desc, rec.id desc
    limit 1
  ) u on true
  left join public.perfiles pf on pf.id = u.recogido_por
  cross join lateral (select interno.pendiente_linea_requisicion(l.id) as cantidad) pendiente
  where r.proyecto_id = p_proyecto and r.estado = 'comprada' and pendiente.cantidad > 0
  order by r.necesaria_para nulls last, r.numero, m.codigo, l.id;
end;
$$;

create or replace function public.registrar_entrada(
  p_proyecto uuid,
  p_proveedor uuid,
  p_documento_tipo public.tipo_documento,
  p_documento_numero text,
  p_comprobante_ruta text,
  p_lineas jsonb,
  p_requisicion uuid default null,
  p_numero_oc text default null,
  p_notas text default null)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_mov uuid;
  v_l jsonb;
  v_material uuid;
  v_cant numeric;
  v_factor numeric;
  v_delta numeric;
  v_costo numeric;
  v_aplicado numeric;
  v_req public.requisiciones;
  v_req_linea uuid;
  v_pedida numeric;
  v_tipo_diferencia text;
  v_recibido_por_linea jsonb := '{}'::jsonb;
  v_diferencias jsonb := '[]'::jsonb;
  v_ver_costos boolean;
begin
  perform interno.exigir_proyecto_activo(p_proyecto);
  perform interno.exigir(
    interno.es_admin() or interno.tiene_rol(p_proyecto, array['bodeguero', 'residente']::public.rol_proyecto[]),
    'Solo el bodeguero o el residente registran entradas', '42501');
  perform interno.validar_lineas(p_lineas);
  perform interno.exigir(p_comprobante_ruta like p_proyecto::text || '/%',
    'Falta la foto de la factura (o no corresponde a este proyecto)');
  v_ver_costos := interno.puede_ver_costos(p_proyecto);

  if p_requisicion is not null then
    select * into v_req from public.requisiciones
    where id = p_requisicion and proyecto_id = p_proyecto
    for update;
    perform interno.exigir(v_req.id is not null, 'La requisición no existe en este proyecto');
    perform interno.exigir(v_req.estado = 'comprada', 'Solo se recibe una requisición en estado "comprada"');
    p_numero_oc := coalesce(nullif(trim(p_numero_oc), ''), v_req.numero_oc);
  end if;

  -- 1.ª pasada: validar y detectar diferencias con la orden de compra.
  for v_l in select value from jsonb_array_elements(p_lineas)
  loop
    v_material := (v_l ->> 'material_id')::uuid;
    v_cant := (v_l ->> 'cantidad')::numeric;
    perform interno.exigir(v_cant > 0, 'Las cantidades deben ser mayores que cero');
    perform interno.exigir(coalesce(nullif(v_l ->> 'costo_unitario', '')::numeric, 0) >= 0, 'El costo no puede ser negativo');
    v_factor := interno.factor(v_material, v_l ->> 'unidad');
    v_req_linea := interno.uuid_o_nulo(v_l ->> 'requisicion_linea_id');
    v_delta := round(v_cant * v_factor, 4);
    v_pedida := 0;
    v_tipo_diferencia := case when p_requisicion is not null then nullif(trim(v_l ->> 'diferencia_tipo'), '') end;
    perform interno.exigir(
      v_tipo_diferencia is null or v_tipo_diferencia in ('faltante', 'sobrante', 'danado', 'material_distinto', 'otro'),
      'El tipo de diferencia no es válido');
    if v_req_linea is not null then
      perform interno.exigir(p_requisicion is not null, 'Indica la requisición de la orden de compra');
      perform interno.exigir(exists (
          select 1 from public.requisicion_lineas
          where id = v_req_linea and requisicion_id = p_requisicion and material_id = v_material),
        'Una línea no corresponde a la requisición indicada');
      -- Si el mismo renglón llega en varias presentaciones, cada cantidad
      -- descuenta de lo pendiente para el siguiente renglón de esta entrada.
      v_aplicado := coalesce((v_recibido_por_linea ->> v_req_linea::text)::numeric, 0);
      v_pedida := greatest(interno.pendiente_linea_requisicion(v_req_linea) - v_aplicado, 0);
      v_recibido_por_linea := v_recibido_por_linea || jsonb_build_object(v_req_linea::text, v_aplicado + v_delta);
      v_tipo_diferencia := coalesce(v_tipo_diferencia, case
        when v_delta < v_pedida then 'faltante'
        when v_delta > v_pedida then 'sobrante'
      end);
    elsif p_requisicion is not null then
      v_tipo_diferencia := coalesce(v_tipo_diferencia, 'material_distinto');
    end if;

    if v_tipo_diferencia is not null then
      v_diferencias := v_diferencias || jsonb_build_array(jsonb_build_object(
        'requisicion_linea_id', v_req_linea, 'material_id', v_material, 'tipo', v_tipo_diferencia,
        'cantidad_pedida_base', v_pedida, 'cantidad_recibida_base', v_delta,
        'descripcion_hoja', nullif(trim(v_l ->> 'descripcion_hoja'), ''),
        'nota', nullif(trim(v_l ->> 'diferencia_nota'), '')));
    end if;
  end loop;

  insert into public.movimientos
    (proyecto_id, tipo, registrado_por, proveedor_id, documento_tipo, documento_numero,
     requisicion_id, numero_oc, comprobante_ruta, requiere_revision, notas)
  values
    (p_proyecto, 'entrada', auth.uid(), p_proveedor, p_documento_tipo, nullif(trim(p_documento_numero), ''),
     p_requisicion, nullif(trim(p_numero_oc), ''), p_comprobante_ruta, jsonb_array_length(v_diferencias) > 0, p_notas)
  returning id into v_mov;

  insert into public.entrada_diferencias
    (movimiento_id, proyecto_id, requisicion_linea_id, material_id, tipo,
     cantidad_pedida_base, cantidad_recibida_base, descripcion_hoja, nota)
  select v_mov, p_proyecto, d.requisicion_linea_id, d.material_id, d.tipo,
    d.cantidad_pedida_base, d.cantidad_recibida_base, d.descripcion_hoja, d.nota
  from jsonb_to_recordset(v_diferencias) as d(
    requisicion_linea_id uuid, material_id uuid, tipo text, cantidad_pedida_base numeric,
    cantidad_recibida_base numeric, descripcion_hoja text, nota text);

  -- 2.ª pasada: aplicar al stock, en orden de material.
  for v_l in
    select value from jsonb_array_elements(p_lineas) order by value ->> 'material_id'
  loop
    v_material := (v_l ->> 'material_id')::uuid;
    v_cant := (v_l ->> 'cantidad')::numeric;
    v_factor := interno.factor(v_material, v_l ->> 'unidad');
    v_delta := round(v_cant * v_factor, 4);
    v_req_linea := interno.uuid_o_nulo(v_l ->> 'requisicion_linea_id');
    v_costo := null;
    if v_req_linea is not null then
      select precio_unitario_base into v_costo from public.requisicion_precios where linea_id = v_req_linea;
    end if;
    if v_ver_costos and nullif(v_l ->> 'costo_unitario', '') is not null then
      v_costo := round((v_l ->> 'costo_unitario')::numeric / v_factor, 6);
    end if;
    v_aplicado := interno.aplicar_linea(p_proyecto, v_material, v_delta, v_costo);
    perform interno.insertar_linea(v_mov, p_proyecto, v_material, v_cant, v_l ->> 'unidad',
                                   v_factor, v_delta, v_aplicado, v_costo is null, v_req_linea);
  end loop;

  -- Si ya no falta nada de la orden de compra, la requisición queda "recibida".
  if p_requisicion is not null and not exists (
    select 1 from public.requisicion_lineas rl
    where rl.requisicion_id = p_requisicion and interno.pendiente_linea_requisicion(rl.id) > 0)
  then
    update public.requisiciones set estado = 'recibida', recibida_en = now() where id = p_requisicion;
  end if;

  return v_mov;
end;
$$;

create or replace function public.revisar_entrada(p_movimiento uuid, p_comentario text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_mov public.movimientos;
begin
  select * into v_mov from public.movimientos where id = p_movimiento;
  perform interno.exigir(v_mov.id is not null and v_mov.requiere_revision, 'Esta entrada no está marcada para revisión');
  perform interno.exigir(interno.usuario_activo(), 'Tu usuario está desactivado', '42501');
  perform interno.exigir(
    interno.es_admin() or interno.tiene_rol(v_mov.proyecto_id, array['gerente', 'compras']::public.rol_proyecto[]),
    'Solo el gerente, Compras o el administrador revisan entradas', '42501');
  insert into public.revisiones_entrada (movimiento_id, proyecto_id, revisado_por, comentario)
  values (p_movimiento, v_mov.proyecto_id, auth.uid(), nullif(trim(p_comentario), ''));
end;
$$;

-- Resumen de entradas verificadas por Bodega de las requisiciones del residente.
create function public.material_recibido_reciente(p_proyecto uuid)
returns table (
  movimiento_id uuid, linea_id uuid, recibido_en timestamptz, requisicion_id uuid, numero bigint,
  material_codigo text, material_descripcion text, cantidad_recibida numeric, unidad text,
  frente text, cantidad_pendiente_base numeric, unidad_base text
)
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform interno.exigir(interno.tiene_rol(p_proyecto, array['residente']::public.rol_proyecto[]),
    'Solo el residente consulta sus entregas recientes', '42501');

  return query
  select mv.id, ml.id, mv.fecha, r.id, r.numero, m.codigo, m.descripcion, ml.cantidad, ml.unidad,
    f.nombre, case when l.id is not null then greatest(interno.pendiente_linea_requisicion(l.id), 0) end, m.unidad_base
  from public.movimientos mv
  join public.requisiciones r on r.id = mv.requisicion_id
  join public.movimiento_lineas ml on ml.movimiento_id = mv.id
  join public.materiales m on m.id = ml.material_id
  left join public.requisicion_lineas l on l.id = ml.requisicion_linea_id
  left join public.frentes f on f.id = l.frente_id
  where mv.proyecto_id = p_proyecto and mv.tipo = 'entrada'
    and r.creado_por = auth.uid() and mv.fecha >= now() - interval '7 days'
    and not exists (select 1 from public.movimientos rev where rev.movimiento_revertido_id = mv.id)
  order by mv.fecha desc, mv.id, m.codigo, ml.id;
end;
$$;

revoke all on function public.registrar_recoleccion(uuid, text, text),
  public.por_recoger(uuid), public.descripciones_proveedor_oc(uuid, uuid[], uuid),
  public.material_recibido_reciente(uuid), public.resumen_cierre(uuid), public.estado_frentes(uuid),
  public.registrar_entrada(uuid, uuid, public.tipo_documento, text, text, jsonb, uuid, text, text),
  public.revisar_entrada(uuid, text) from public, anon, authenticated, service_role;
grant execute on function public.registrar_recoleccion(uuid, text, text),
  public.por_recoger(uuid), public.descripciones_proveedor_oc(uuid, uuid[], uuid),
  public.material_recibido_reciente(uuid), public.resumen_cierre(uuid), public.estado_frentes(uuid),
  public.registrar_entrada(uuid, uuid, public.tipo_documento, text, text, jsonb, uuid, text, text),
  public.revisar_entrada(uuid, text) to authenticated;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.recolecciones, public.entrada_diferencias, public.revisiones_entrada;
  end if;
end;
$$;
