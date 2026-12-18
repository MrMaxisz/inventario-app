-- Expediente privado y proyección de materiales al cierre.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('expediente', 'expediente', false, 10485760, array[
  'application/pdf', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-excel', 'text/csv',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'image/jpeg', 'image/png', 'image/webp'
]);

create table public.documentos_proyecto (
  id uuid primary key default gen_random_uuid(),
  proyecto_id uuid not null references public.proyectos(id),
  tipo text not null check (tipo in ('planilla', 'plano', 'contrato', 'acta', 'otro')),
  nombre text not null check (trim(nombre) <> ''),
  archivo_nombre text not null check (trim(archivo_nombre) <> ''),
  ruta text not null unique,
  mime text not null,
  tamano_bytes bigint not null check (tamano_bytes between 1 and 10485760),
  frente_id uuid references public.frentes(id),
  periodo text check (char_length(periodo) <= 100),
  notas text,
  subido_por uuid not null references public.perfiles(id) default auth.uid(),
  subido_en timestamptz not null default now(),
  eliminado_en timestamptz,
  eliminado_por uuid references public.perfiles(id),
  motivo_eliminacion text
);
create index documentos_proyecto_recientes_idx on public.documentos_proyecto(proyecto_id, subido_en desc, id)
where eliminado_en is null;

create table public.imprevistos (
  id uuid primary key default gen_random_uuid(),
  proyecto_id uuid not null references public.proyectos(id),
  frente_id uuid references public.frentes(id),
  partida_id uuid references public.partidas(id),
  descripcion text not null check (trim(descripcion) <> ''),
  monto_estimado_usd numeric(14, 2) not null check (monto_estimado_usd > 0 and monto_estimado_usd <> 'NaN'::numeric),
  estado text not null default 'abierto' check (estado in ('abierto', 'resuelto', 'descartado')),
  fecha date not null default ((now() at time zone 'America/El_Salvador')::date),
  registrado_por uuid not null references public.perfiles(id) default auth.uid(),
  registrado_en timestamptz not null default now(),
  cerrado_por uuid references public.perfiles(id),
  cerrado_en timestamptz,
  nota_cierre text
);
create index imprevistos_proyecto_estado_idx on public.imprevistos(proyecto_id, estado, frente_id);

alter table public.documentos_proyecto enable row level security;
alter table public.imprevistos enable row level security;
revoke all on public.documentos_proyecto, public.imprevistos from public, anon, authenticated, service_role;
grant select on public.documentos_proyecto, public.imprevistos to authenticated;

create or replace function interno.puede_ver_expediente(p_proyecto uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select interno.es_admin() or (
    p_proyecto in (select interno.mis_proyectos())
    and not interno.tiene_rol(p_proyecto, array['transporte']::public.rol_proyecto[])
  )
$$;

create or replace function interno.puede_subir_expediente(p_proyecto uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select interno.es_admin()
    or interno.tiene_rol(p_proyecto, array['residente', 'gerente', 'compras']::public.rol_proyecto[])
$$;

create or replace function interno.ruta_expediente_valida(p_ruta text, p_proyecto uuid)
returns boolean
language sql immutable set search_path = ''
as $$
  select split_part(p_ruta, '/', 1) = p_proyecto::text
    and p_ruta ~ '^[0-9a-f-]{36}/[0-9]{4}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}[.](pdf|xlsx|xls|csv|docx|jpg|png|webp)$'
$$;

create policy documentos_proyecto_leer on public.documentos_proyecto for select to authenticated
using (eliminado_en is null and interno.puede_ver_expediente(proyecto_id));

create policy imprevistos_leer on public.imprevistos for select to authenticated
using (interno.puede_ver_costos(proyecto_id));

create policy expediente_leer on storage.objects for select to authenticated
using (
  bucket_id = 'expediente'
  and exists (select 1 from public.documentos_proyecto d where d.ruta = storage.objects.name)
);

create policy expediente_subir on storage.objects for insert to authenticated
with check (
  bucket_id = 'expediente' and exists (
    select 1 from public.proyectos p
    where p.id = interno.uuid_o_nulo(split_part(storage.objects.name, '/', 1))
      and p.estado = 'activo'
      and interno.ruta_expediente_valida(storage.objects.name, p.id)
      and interno.puede_subir_expediente(p.id)
  )
);

create trigger auditar after insert or update on public.documentos_proyecto
for each row execute function interno.auditar();
create trigger auditar after insert or update on public.imprevistos
for each row execute function interno.auditar();

create policy bitacora_expediente_leer on public.bitacora as restrictive for select to authenticated
using (tabla <> 'documentos_proyecto' or interno.puede_ver_expediente(proyecto_id));
create policy bitacora_imprevistos_leer on public.bitacora as restrictive for select to authenticated
using (tabla <> 'imprevistos' or interno.puede_ver_costos(proyecto_id));

create or replace function public.registrar_documento(
  p_proyecto uuid, p_tipo text, p_nombre text, p_archivo_nombre text, p_ruta text, p_mime text,
  p_tamano bigint, p_frente uuid default null, p_periodo text default null, p_notas text default null)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_id uuid;
  v_meta jsonb;
  v_mime text;
begin
  perform interno.exigir_proyecto_activo(p_proyecto);
  perform interno.exigir(interno.puede_subir_expediente(p_proyecto), 'No tienes permiso para subir documentos', '42501');
  perform interno.exigir(interno.ruta_expediente_valida(p_ruta, p_proyecto), 'La ruta del archivo no corresponde al proyecto o no tiene un formato válido');
  perform interno.exigir(nullif(trim(p_nombre), '') is not null and nullif(trim(p_archivo_nombre), '') is not null,
    'Escribe el nombre del documento');
  perform interno.exigir(p_frente is null or exists (
    select 1 from public.frentes f where f.id = p_frente and f.proyecto_id = p_proyecto
  ), 'El frente no pertenece al proyecto');

  v_mime := case split_part(p_ruta, '.', 2)
    when 'pdf' then 'application/pdf'
    when 'xlsx' then 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    when 'xls' then 'application/vnd.ms-excel'
    when 'csv' then 'text/csv'
    when 'docx' then 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    when 'jpg' then 'image/jpeg'
    when 'png' then 'image/png'
    when 'webp' then 'image/webp'
  end;
  perform interno.exigir(v_mime = p_mime, 'El tipo de archivo no coincide con la extensión');
  select o.metadata into v_meta
  from storage.objects o
  where o.bucket_id = 'expediente' and o.name = p_ruta and o.owner_id = auth.uid()::text;
  perform interno.exigir(found, 'No se encontró el archivo que subiste al expediente');
  perform interno.exigir(v_meta ->> 'mimetype' = p_mime, 'El tipo de archivo guardado no coincide');
  perform interno.exigir(p_tamano between 1 and 10485760 and v_meta ->> 'size' = p_tamano::text,
    'El tamaño del archivo debe coincidir con el de Storage y ser como máximo de 10 MB');

  insert into public.documentos_proyecto
    (proyecto_id, tipo, nombre, archivo_nombre, ruta, mime, tamano_bytes, frente_id, periodo, notas)
  values (p_proyecto, p_tipo, trim(p_nombre), p_archivo_nombre, p_ruta, p_mime, p_tamano, p_frente,
    nullif(trim(p_periodo), ''), nullif(trim(p_notas), ''))
  on conflict (ruta) do nothing
  returning id into v_id;
  if v_id is null then
    -- Un reintento después de perder la respuesta conserva el registro original.
    select d.id into v_id from public.documentos_proyecto d
    where d.ruta = p_ruta and d.subido_por = auth.uid() and d.eliminado_en is null;
    perform interno.exigir(found, 'La ruta ya pertenece a un documento quitado');
  end if;
  return v_id;
end;
$$;

create or replace function public.eliminar_documento(p_documento uuid, p_motivo text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_doc public.documentos_proyecto%rowtype;
begin
  select * into v_doc from public.documentos_proyecto d
  where d.id = p_documento and d.eliminado_en is null and interno.puede_ver_expediente(d.proyecto_id);
  perform interno.exigir(found, 'No se encontró el documento');
  perform interno.exigir_proyecto_activo(v_doc.proyecto_id);
  perform interno.exigir(v_doc.subido_por = auth.uid() or interno.es_admin()
    or interno.tiene_rol(v_doc.proyecto_id, array['gerente']::public.rol_proyecto[]),
    'No tienes permiso para quitar este documento', '42501');
  perform interno.exigir(nullif(trim(p_motivo), '') is not null, 'Escribe el motivo para quitar el documento');
  update public.documentos_proyecto set eliminado_en = now(), eliminado_por = auth.uid(),
    motivo_eliminacion = trim(p_motivo)
  where id = p_documento and eliminado_en is null;
end;
$$;

create or replace function public.guardar_imprevisto(
  p_id uuid default null, p_proyecto uuid default null, p_descripcion text default null,
  p_monto numeric default null, p_frente uuid default null, p_partida uuid default null, p_fecha date default null)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_id uuid;
  v_fecha date := coalesce(p_fecha, (now() at time zone 'America/El_Salvador')::date);
begin
  perform interno.exigir_proyecto_activo(p_proyecto);
  perform interno.exigir(interno.puede_ver_costos(p_proyecto) and (interno.es_admin()
      or interno.tiene_rol(p_proyecto, array['residente', 'gerente']::public.rol_proyecto[])),
    'Necesitas permiso para editar imprevistos y ver costos', '42501');
  perform interno.exigir(nullif(trim(p_descripcion), '') is not null, 'Escribe la descripción del imprevisto');
  perform interno.exigir(round(p_monto, 2) > 0 and round(p_monto, 2) < 1000000000000, 'El monto estimado debe ser mayor que cero y válido');
  perform interno.exigir(p_frente is null or exists (
    select 1 from public.frentes f where f.id = p_frente and f.proyecto_id = p_proyecto
  ), 'El frente no pertenece al proyecto');
  perform interno.exigir(p_partida is null or exists (
    select 1 from public.partidas p where p.id = p_partida and p.proyecto_id = p_proyecto
  ), 'La partida no pertenece al proyecto');

  if p_id is null then
    insert into public.imprevistos (proyecto_id, frente_id, partida_id, descripcion, monto_estimado_usd, fecha)
    values (p_proyecto, p_frente, p_partida, trim(p_descripcion), p_monto, v_fecha) returning id into v_id;
  else
    update public.imprevistos set descripcion = trim(p_descripcion), monto_estimado_usd = p_monto,
      frente_id = p_frente, partida_id = p_partida, fecha = v_fecha
    where id = p_id and proyecto_id = p_proyecto and estado = 'abierto' returning id into v_id;
    perform interno.exigir(found, 'No se encontró un imprevisto abierto en este proyecto');
  end if;
  return v_id;
end;
$$;

create or replace function public.cerrar_imprevisto(p_id uuid, p_estado text, p_nota text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_proyecto uuid;
begin
  select i.proyecto_id into v_proyecto from public.imprevistos i
  where i.id = p_id and interno.puede_ver_costos(i.proyecto_id);
  perform interno.exigir(found, 'No se encontró el imprevisto o no tienes acceso', '42501');
  perform interno.exigir_proyecto_activo(v_proyecto);
  perform interno.exigir(interno.es_admin() or interno.tiene_rol(v_proyecto, array['gerente']::public.rol_proyecto[]),
    'Solo el gerente o el administrador pueden cerrar imprevistos', '42501');
  perform interno.exigir(p_estado in ('resuelto', 'descartado'), 'Elige un estado de cierre válido');
  perform interno.exigir(nullif(trim(p_nota), '') is not null, 'Escribe la nota de cierre');
  update public.imprevistos set estado = p_estado, nota_cierre = trim(p_nota),
    cerrado_por = auth.uid(), cerrado_en = now()
  where id = p_id and estado = 'abierto';
  perform interno.exigir(found, 'El imprevisto ya está cerrado');
end;
$$;

create index movimiento_lineas_material_idx on public.movimiento_lineas(material_id);

create or replace function interno.entradas_con_precio(p_material uuid)
returns table (
  linea_id uuid, movimiento_id uuid, movimiento_numero bigint, fecha timestamptz, proyecto_codigo text, proyecto_nombre text,
  proyecto_estado public.estado_proyecto, proveedor text, cantidad_base numeric,
  costo_unitario_base numeric, costo_estimado boolean, numero_requisicion bigint, numero_oc text
)
language sql stable security definer set search_path = ''
as $$
  select l.id, m.id, m.numero, m.fecha, p.codigo, p.nombre, p.estado, pr.nombre, l.delta_base,
    c.costo_unitario_base, c.costo_estimado, r.numero, coalesce(m.numero_oc, r.numero_oc)
  from public.movimiento_lineas l
  join public.movimientos m on m.id = l.movimiento_id
  join public.movimiento_lineas_costo c on c.linea_id = l.id
  join public.proyectos p on p.id = m.proyecto_id
  left join public.proveedores pr on pr.id = m.proveedor_id
  left join public.requisiciones r on r.id = m.requisicion_id
  where l.material_id = p_material and m.tipo = 'entrada'
    and not exists (select 1 from public.movimientos rev where rev.movimiento_revertido_id = m.id)
    and interno.puede_ver_costos(m.proyecto_id)
$$;

create or replace function public.precios_pagados(p_material uuid)
returns table (
  fecha timestamptz, proyecto_codigo text, proyecto_nombre text,
  proyecto_estado public.estado_proyecto, proveedor text, cantidad_base numeric,
  costo_unitario_base numeric, costo_estimado boolean, numero_requisicion bigint, numero_oc text
)
language sql stable security definer set search_path = ''
as $$
  select e.fecha, e.proyecto_codigo, e.proyecto_nombre, e.proyecto_estado, e.proveedor,
    e.cantidad_base, e.costo_unitario_base, e.costo_estimado, e.numero_requisicion, e.numero_oc
  from interno.entradas_con_precio(p_material) e
  order by e.fecha desc, e.movimiento_numero desc, e.linea_id desc
  limit 100
$$;

create or replace function public.resumen_precios_pagados(p_material uuid)
returns table (
  ultimo_precio numeric, ultima_fecha timestamptz, ultimo_proveedor text, ultimo_estimado boolean,
  minimo numeric, maximo numeric, promedio_ponderado numeric, cantidad_compras bigint
)
language sql stable security definer set search_path = ''
as $$
  with entradas as (
    select * from interno.entradas_con_precio(p_material)
  ), ultima as (
    select * from entradas e order by e.fecha desc, e.movimiento_numero desc, e.linea_id desc limit 1
  ), periodo as (
    select min(e.costo_unitario_base) as minimo, max(e.costo_unitario_base) as maximo,
      sum(e.costo_unitario_base * e.cantidad_base) / nullif(sum(e.cantidad_base), 0) as promedio,
      count(distinct e.movimiento_id) as compras
    from entradas e where e.fecha >= now() - interval '12 months'
  )
  select u.costo_unitario_base, u.fecha, u.proveedor, u.costo_estimado,
    p.minimo, p.maximo, p.promedio, p.compras
  from periodo p left join ultima u on true
$$;

-- PostgreSQL exige recrear la RPC para agregar una columna de salida.
drop function public.estado_presupuesto_frentes(uuid);

create or replace function interno.calculo_presupuesto_frentes(p_proyecto uuid)
returns table (
  frente_id uuid, frente text, tipo text, orden integer, activo boolean,
  asignado_usd numeric, ejecutado_usd numeric, comprometido_usd numeric,
  por_comprar_usd numeric, consumido_usd numeric, saldo_proyectado_usd numeric,
  lineas_sin_precio integer, lineas_estimadas integer
)
language plpgsql stable security definer set search_path = ''
as $$
begin
  return query
  with frentes_proyecto as (
    select f.id, f.nombre, f.tipo, f.orden, f.activo
    from public.frentes f
    where f.proyecto_id = p_proyecto
  ), movimientos_valorados as (
    select
      case when m.tipo = 'reversion' then o.tipo else m.tipo end as tipo_origen,
      case when m.tipo = 'reversion' then o.frente_id else m.frente_id end as frente_movimiento,
      rl.frente_id as frente_requisicion,
      c.valor
    from public.movimientos m
    left join public.movimientos o on o.id = m.movimiento_revertido_id
    join public.movimiento_lineas ml on ml.movimiento_id = m.id
    join public.movimiento_lineas_costo c on c.linea_id = ml.id
    left join public.requisicion_lineas rl on rl.id = ml.requisicion_linea_id
    where m.proyecto_id = p_proyecto
      and (m.tipo in ('entrada', 'compra_urgente', 'salida', 'devolucion')
           or (m.tipo = 'reversion' and o.tipo in ('entrada', 'compra_urgente', 'salida', 'devolucion')))
  ), ejecutado as (
    select mv.frente_requisicion as id, sum(mv.valor) as total
    from movimientos_valorados mv
    where mv.tipo_origen in ('entrada', 'compra_urgente')
    group by mv.frente_requisicion
  ), consumido as (
    -- El valor de una salida es negativo y el de una devolución, positivo.
    select mv.frente_movimiento as id, -sum(mv.valor) as total
    from movimientos_valorados mv
    where mv.tipo_origen in ('salida', 'devolucion') and mv.frente_movimiento is not null
    group by mv.frente_movimiento
  ), requisiciones_pendientes as (
    select rl.frente_id as id,
      sum(greatest(interno.pendiente_linea_requisicion(rl.id), 0) * rp.precio_unitario_base)
        filter (where r.estado = 'comprada' and rp.linea_id is not null) as comprometido,
      -- Usa el precio negociado o el de la oferta elegida, en la unidad base.
      sum(rl.cantidad_base * coalesce(rp.precio_unitario_base, cl.precio_unitario / rl.factor,
                                     nullif(sc.costo_promedio, 0)))
        filter (where r.estado = 'aprobada') as por_comprar,
      (count(*) filter (where rp.linea_id is null
                          and (r.estado = 'comprada' or (cl.linea_id is null and nullif(sc.costo_promedio, 0) is null))))::integer as sin_precio,
      (count(*) filter (where r.estado = 'aprobada' and rp.linea_id is null and cl.linea_id is null
                          and nullif(sc.costo_promedio, 0) is not null))::integer as estimadas
    from public.requisiciones r
    join public.requisicion_lineas rl on rl.requisicion_id = r.id
    left join public.requisicion_precios rp on rp.linea_id = rl.id
    left join public.cotizaciones co on co.requisicion_id = r.id and co.elegida
      and r.estado = 'aprobada' and interno.puede_ver_cotizaciones(p_proyecto)
    left join public.cotizacion_lineas cl on cl.cotizacion_id = co.id and cl.linea_id = rl.id
    left join public.saldos_costo sc on sc.proyecto_id = r.proyecto_id and sc.material_id = rl.material_id
    where r.proyecto_id = p_proyecto and r.estado in ('aprobada', 'comprada')
    group by rl.frente_id
  ), montos as (
    select k.id, coalesce(f.nombre, 'Sin frente') as nombre, f.tipo, f.orden, f.activo,
      coalesce(fm.materiales_usd, 0) as asignado,
      round(coalesce(e.total, 0), 2) as ejecutado,
      round(coalesce(rp.comprometido, 0) + case when k.id is null then coalesce((
        select sum(cu.total_usd) from public.compras_urgentes cu
        where cu.proyecto_id = p_proyecto and cu.estado = 'pendiente'
      ), 0) else 0 end, 2) as comprometido,
      round(coalesce(rp.por_comprar, 0), 2) as por_comprar,
      round(coalesce(c.total, 0), 2) as consumido,
      coalesce(rp.sin_precio, 0) as sin_precio,
      coalesce(rp.estimadas, 0) as estimadas
    from (select fp.id from frentes_proyecto fp union all select null::uuid) k
    left join frentes_proyecto f on f.id = k.id
    left join public.frente_montos fm on fm.frente_id = k.id
    left join ejecutado e on e.id is not distinct from k.id
    left join consumido c on c.id = k.id
    left join requisiciones_pendientes rp on rp.id is not distinct from k.id
  )
  select m.id, m.nombre, m.tipo, m.orden, m.activo, m.asignado,
    m.ejecutado, m.comprometido, m.por_comprar, m.consumido,
    m.asignado - m.ejecutado - m.comprometido - m.por_comprar, m.sin_precio, m.estimadas
  from montos m;
end;
$$;

create or replace function public.estado_presupuesto_frentes(p_proyecto uuid)
returns table (
  frente_id uuid, frente text, tipo text, orden integer, activo boolean,
  asignado_usd numeric, ejecutado_usd numeric, comprometido_usd numeric,
  por_comprar_usd numeric, consumido_usd numeric, saldo_proyectado_usd numeric,
  lineas_sin_precio integer, lineas_estimadas integer, imprevistos_abiertos_usd numeric
)
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform interno.exigir(interno.puede_ver_presupuesto_frentes(p_proyecto),
    'No tienes acceso al presupuesto por frente. Se requiere el permiso «ver costos».', '42501');
  return query
  with abiertos as (
    select i.frente_id, sum(i.monto_estimado_usd) as total
    from public.imprevistos i
    where i.proyecto_id = p_proyecto and i.estado = 'abierto'
    group by i.frente_id
  )
  select f.frente_id, f.frente, f.tipo, f.orden, f.activo,
    f.asignado_usd, f.ejecutado_usd, f.comprometido_usd, f.por_comprar_usd, f.consumido_usd,
    f.saldo_proyectado_usd - coalesce(a.total, 0), f.lineas_sin_precio, f.lineas_estimadas, coalesce(a.total, 0)
  from interno.calculo_presupuesto_frentes(p_proyecto) f
  left join abiertos a on a.frente_id is not distinct from f.frente_id
  where f.frente_id is not null or f.ejecutado_usd <> 0 or f.comprometido_usd <> 0
    or f.por_comprar_usd <> 0 or f.lineas_sin_precio <> 0 or f.lineas_estimadas <> 0 or a.total > 0
  order by f.frente_id is null, f.orden, f.frente, f.frente_id;
end;
$$;

create or replace function public.proyeccion_cierre(p_proyecto uuid)
returns table (
  asignado_usd numeric, ejecutado_usd numeric, comprometido_usd numeric, por_comprar_usd numeric,
  imprevistos_abiertos_usd numeric, proyectado_usd numeric, saldo_proyectado_usd numeric, lineas_sin_precio bigint
)
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform interno.exigir(interno.puede_ver_costos(p_proyecto),
    'Necesitas el permiso «ver costos» en este proyecto', '42501');
  return query
  with partidas as (
    select coalesce(sum(p.materiales_usd), 0) as asignado,
      coalesce(sum(p.ejecutado_usd), 0) as ejecutado, coalesce(sum(p.comprometido_usd), 0) as comprometido
    from public.estado_partidas(p_proyecto) p
  ), frentes as (
    select coalesce(sum(f.por_comprar_usd), 0) as por_comprar, coalesce(sum(f.lineas_sin_precio), 0) as sin_precio
    from interno.calculo_presupuesto_frentes(p_proyecto) f
  ), abiertos as (
    select coalesce(sum(i.monto_estimado_usd), 0) as total
    from public.imprevistos i where i.proyecto_id = p_proyecto and i.estado = 'abierto'
  )
  select p.asignado, p.ejecutado, p.comprometido, f.por_comprar, a.total,
    calculo.proyectado, p.asignado - calculo.proyectado, f.sin_precio
  from partidas p cross join frentes f cross join abiertos a
  cross join lateral (select p.ejecutado + p.comprometido + f.por_comprar + a.total as proyectado) calculo;
end;
$$;

-- Regla provisional. Las requisiciones recibidas pasaron por Compras y conservan esa condición.
create or replace function interno.frente_material_completo(p_frente uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.frentes f where f.id = p_frente and f.activo)
    and exists (
      select 1 from public.requisicion_lineas l
      join public.requisiciones r on r.id = l.requisicion_id
      where l.frente_id = p_frente and r.estado in ('comprada', 'recibida')
        and coalesce(l.cantidad_comprada_base, l.cantidad_base) > 0
    )
    and not exists (
      select 1 from public.requisicion_lineas l
      join public.requisiciones r on r.id = l.requisicion_id
      where l.frente_id = p_frente and r.estado in ('aprobada', 'comprada')
        and interno.pendiente_linea_requisicion(l.id) > 0
    )
$$;

create or replace function public.frentes_completos(p_proyecto uuid)
returns table (frente_id uuid, frente text, completo_desde timestamptz, total_lineas bigint)
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform interno.exigir(interno.puede_ver_expediente(p_proyecto), 'No tienes acceso a este proyecto', '42501');
  return query
  select f.id, f.nombre, recepcion.ultima_fecha, recepcion.lineas
  from public.frentes f
  cross join lateral (
    select max(ultima.fecha) as ultima_fecha, count(*) as lineas
    from public.requisicion_lineas l
    join public.requisiciones r on r.id = l.requisicion_id
    left join lateral (
      select max(m.fecha) as fecha
      from public.movimiento_lineas ml
      join public.movimientos m on m.id = ml.movimiento_id
      where ml.requisicion_linea_id = l.id and m.tipo = 'entrada'
        and not exists (select 1 from public.movimientos rev where rev.movimiento_revertido_id = m.id)
    ) ultima on true
    where l.frente_id = f.id and r.estado in ('aprobada', 'comprada', 'recibida')
  ) recepcion
  where f.proyecto_id = p_proyecto and interno.frente_material_completo(f.id)
  order by recepcion.ultima_fecha desc nulls last, f.orden, f.nombre, f.id;
end;
$$;

revoke all on function interno.puede_ver_expediente(uuid), interno.puede_subir_expediente(uuid),
  interno.ruta_expediente_valida(text, uuid), interno.entradas_con_precio(uuid),
  interno.calculo_presupuesto_frentes(uuid), interno.frente_material_completo(uuid)
  from public, anon, authenticated, service_role;
grant execute on function interno.puede_ver_expediente(uuid), interno.puede_subir_expediente(uuid),
  interno.ruta_expediente_valida(text, uuid) to authenticated;

revoke all on function public.registrar_documento(uuid, text, text, text, text, text, bigint, uuid, text, text),
  public.eliminar_documento(uuid, text), public.guardar_imprevisto(uuid, uuid, text, numeric, uuid, uuid, date),
  public.cerrar_imprevisto(uuid, text, text), public.precios_pagados(uuid), public.resumen_precios_pagados(uuid),
  public.estado_presupuesto_frentes(uuid), public.proyeccion_cierre(uuid), public.frentes_completos(uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.registrar_documento(uuid, text, text, text, text, text, bigint, uuid, text, text),
  public.eliminar_documento(uuid, text), public.guardar_imprevisto(uuid, uuid, text, numeric, uuid, uuid, date),
  public.cerrar_imprevisto(uuid, text, text), public.precios_pagados(uuid), public.resumen_precios_pagados(uuid),
  public.estado_presupuesto_frentes(uuid), public.proyeccion_cierre(uuid), public.frentes_completos(uuid)
  to authenticated;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.documentos_proyecto, public.imprevistos;
  end if;
end;
$$;
