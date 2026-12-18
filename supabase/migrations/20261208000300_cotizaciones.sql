-- Fase 4 · Cotizaciones y comparativo de requisiciones.
create table public.cotizaciones (
  id uuid primary key default gen_random_uuid(),
  requisicion_id uuid not null references public.requisiciones (id) on delete cascade,
  proyecto_id uuid not null references public.proyectos (id),
  proveedor_id uuid not null references public.proveedores (id),
  referencia text,
  fecha date not null default current_date,
  valida_hasta date,
  credito_dias integer not null default 0 check (credito_dias >= 0),
  entrega_dias integer not null default 0 check (entrega_dias >= 0),
  transporte text not null check (transporte in ('incluido', 'recoger', 'cobrado')),
  costo_transporte_usd numeric(14, 2) not null default 0 check (costo_transporte_usd >= 0 and costo_transporte_usd < 'Infinity'::numeric),
  notas text,
  elegida boolean not null default false,
  motivo_eleccion text,
  elegida_por uuid references public.perfiles (id),
  elegida_en timestamptz,
  creado_por uuid not null default auth.uid() references public.perfiles (id),
  creado_en timestamptz not null default now(),
  constraint cotizaciones_proveedor_unico unique (requisicion_id, proveedor_id)
);
create unique index cotizaciones_una_elegida on public.cotizaciones (requisicion_id) where elegida;

create table public.cotizacion_lineas (
  cotizacion_id uuid not null references public.cotizaciones (id) on delete cascade,
  linea_id uuid not null references public.requisicion_lineas (id) on delete cascade,
  proyecto_id uuid not null references public.proyectos (id),
  precio_unitario numeric(14, 4) not null check (precio_unitario >= 0 and precio_unitario < 'Infinity'::numeric),
  notas text,
  primary key (cotizacion_id, linea_id)
);
create index cotizacion_lineas_linea_idx on public.cotizacion_lineas (linea_id);

alter table public.requisiciones
  add column cotizacion_id uuid references public.cotizaciones (id);
create index requisiciones_cotizacion_idx on public.requisiciones (cotizacion_id)
  where cotizacion_id is not null;

create function interno.puede_ver_cotizaciones(p_proyecto uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select interno.es_admin() or (
    not interno.tiene_rol(p_proyecto, array['residente', 'bodeguero', 'tecnico']::public.rol_proyecto[])
    and (interno.puede_ver_costos(p_proyecto)
         or interno.tiene_rol(p_proyecto, array['compras']::public.rol_proyecto[])))
$$;

create function interno.puede_editar_cotizaciones(p_requisicion uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.requisiciones r
    join public.proyectos p on p.id = r.proyecto_id
    where r.id = p_requisicion and r.estado = 'aprobada' and p.estado = 'activo'
      and interno.tiene_rol(r.proyecto_id, array['compras']::public.rol_proyecto[]))
$$;

-- Comparte el bloqueo con el registro de la OC y la elección de proveedor.
create function interno.bloquear_requisicion_para_cotizar(p_requisicion uuid)
returns public.requisiciones
language plpgsql security definer set search_path = ''
as $$
declare
  v_r public.requisiciones;
begin
  select * into v_r from public.requisiciones where id = p_requisicion for update;
  perform interno.exigir(interno.tiene_rol(v_r.proyecto_id, array['compras']::public.rol_proyecto[]),
    'Solo el área de compras gestiona cotizaciones', '42501');
  perform interno.exigir_proyecto_activo(v_r.proyecto_id);
  perform interno.exigir(v_r.estado = 'aprobada', 'Solo se cotiza una requisición aprobada');
  return v_r;
end;
$$;

create function interno.preparar_cotizacion()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_r public.requisiciones;
begin
  if tg_op = 'DELETE' then
    -- El borrado en cascada ya eliminó la requisición.
    if exists (select 1 from public.requisiciones where id = old.requisicion_id) then
      perform interno.bloquear_requisicion_para_cotizar(old.requisicion_id);
      perform interno.exigir(not old.elegida, 'Cambia la elección antes de borrar esta cotización');
    end if;
    return old;
  end if;

  v_r := interno.bloquear_requisicion_para_cotizar(new.requisicion_id);
  new.proyecto_id := v_r.proyecto_id;
  return new;
end;
$$;

create function interno.preparar_cotizacion_linea()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_requisicion uuid;
  v_r public.requisiciones;
begin
  select c.requisicion_id into v_requisicion from public.cotizaciones c
  where c.id = coalesce(new.cotizacion_id, old.cotizacion_id);
  if tg_op = 'DELETE' then
    if exists (select 1 from public.requisiciones where id = v_requisicion) then
      perform interno.bloquear_requisicion_para_cotizar(v_requisicion);
    end if;
    return old;
  end if;

  v_r := interno.bloquear_requisicion_para_cotizar(v_requisicion);
  perform interno.exigir(exists (
    select 1 from public.requisicion_lineas rl
    where rl.id = new.linea_id and rl.requisicion_id = v_r.id
  ), 'La línea no pertenece a esta requisición');
  new.proyecto_id := v_r.proyecto_id;
  return new;
end;
$$;

revoke all on function interno.puede_ver_cotizaciones(uuid),
  interno.puede_editar_cotizaciones(uuid) from public, anon, service_role;
grant execute on function interno.puede_ver_cotizaciones(uuid),
  interno.puede_editar_cotizaciones(uuid) to authenticated;
revoke all on function interno.bloquear_requisicion_para_cotizar(uuid),
  interno.preparar_cotizacion(), interno.preparar_cotizacion_linea() from public, anon, authenticated, service_role;

create trigger preparar_cotizacion
  before insert or delete or update of proveedor_id, referencia, fecha, valida_hasta,
    credito_dias, entrega_dias, transporte, costo_transporte_usd, notas on public.cotizaciones
  for each row execute function interno.preparar_cotizacion();
create trigger preparar_cotizacion_linea
  before insert or update or delete on public.cotizacion_lineas
  for each row execute function interno.preparar_cotizacion_linea();

alter table public.cotizaciones enable row level security;
alter table public.cotizacion_lineas enable row level security;
revoke all on public.cotizaciones, public.cotizacion_lineas from public, anon, authenticated;
grant select, delete on public.cotizaciones, public.cotizacion_lineas to authenticated;
grant insert (requisicion_id, proveedor_id, referencia, fecha, valida_hasta, credito_dias, entrega_dias,
  transporte, costo_transporte_usd, notas) on public.cotizaciones to authenticated;
grant update (proveedor_id, referencia, fecha, valida_hasta, credito_dias, entrega_dias,
  transporte, costo_transporte_usd, notas) on public.cotizaciones to authenticated;
grant insert (cotizacion_id, linea_id, precio_unitario, notas) on public.cotizacion_lineas to authenticated;
grant update (precio_unitario, notas) on public.cotizacion_lineas to authenticated;

create policy cotizaciones_leer on public.cotizaciones for select to authenticated
  using (interno.puede_ver_cotizaciones(proyecto_id));
create policy cotizaciones_crear on public.cotizaciones for insert to authenticated
  with check (interno.puede_editar_cotizaciones(requisicion_id));
create policy cotizaciones_editar on public.cotizaciones for update to authenticated
  using (interno.puede_editar_cotizaciones(requisicion_id))
  with check (interno.puede_editar_cotizaciones(requisicion_id));
create policy cotizaciones_borrar on public.cotizaciones for delete to authenticated
  using (not elegida and interno.puede_editar_cotizaciones(requisicion_id));

create policy cotizacion_lineas_leer on public.cotizacion_lineas for select to authenticated
  using (interno.puede_ver_cotizaciones(proyecto_id));
create policy cotizacion_lineas_escribir on public.cotizacion_lineas for all to authenticated
  using (exists (select 1 from public.cotizaciones c
                 where c.id = cotizacion_id and interno.puede_editar_cotizaciones(c.requisicion_id)))
  with check (exists (select 1 from public.cotizaciones c
                      where c.id = cotizacion_id and interno.puede_editar_cotizaciones(c.requisicion_id)));

create trigger auditar after insert or update or delete on public.cotizaciones
  for each row execute function interno.auditar();
create trigger auditar after insert or update or delete on public.cotizacion_lineas
  for each row execute function interno.auditar();
create policy bitacora_cotizaciones_leer on public.bitacora as restrictive for select to authenticated
  using (tabla not in ('cotizaciones', 'cotizacion_lineas') or interno.puede_ver_cotizaciones(proyecto_id));

-- El detalle de una OC ligada tampoco debe revelar los precios de la oferta.
create policy requisicion_precios_cotizacion_leer on public.requisicion_precios
  as restrictive for select to authenticated
  using (
    interno.puede_ver_cotizaciones(proyecto_id) or not exists (
      select 1 from public.requisicion_lineas rl
      join public.requisiciones r on r.id = rl.requisicion_id
      where rl.id = linea_id and r.cotizacion_id is not null)
  );

create function public.comparativo_cotizaciones(p_requisicion uuid)
returns table (
  cotizacion_id uuid, proveedor text, referencia text, fecha date, valida_hasta date,
  vencida boolean, credito_dias integer, entrega_dias integer, transporte text,
  subtotal_usd numeric, transporte_usd numeric, total_usd numeric,
  lineas_cotizadas integer, lineas_totales integer, completa boolean, mas_barata boolean,
  elegida boolean, motivo_eleccion text
)
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform interno.exigir(exists (
    select 1 from public.requisiciones r
    where r.id = p_requisicion and interno.puede_ver_cotizaciones(r.proyecto_id)
  ), 'No tienes acceso a las cotizaciones de esta requisición', '42501');

  return query
  with lineas as (
    select count(*)::integer as total from public.requisicion_lineas rl
    where rl.requisicion_id = p_requisicion
  ), ofertas as (
    select c.*, p.nombre,
      coalesce(detalle.subtotal, 0) as subtotal,
      case when c.transporte in ('recoger', 'cobrado') then c.costo_transporte_usd else 0 end as flete,
      detalle.cotizadas, l.total as solicitadas, detalle.cotizadas = l.total as es_completa
    from public.cotizaciones c
    join public.proveedores p on p.id = c.proveedor_id
    cross join lineas l
    cross join lateral (
      select sum(rl.cantidad * cl.precio_unitario) as subtotal, count(*)::integer as cotizadas
      from public.cotizacion_lineas cl
      join public.requisicion_lineas rl on rl.id = cl.linea_id
      where cl.cotizacion_id = c.id
    ) detalle
    where c.requisicion_id = p_requisicion
  ), totales as (
    select o.*, o.subtotal + o.flete as total,
      min(o.subtotal + o.flete) filter (where o.es_completa) over () as minimo
    from ofertas o
  )
  select t.id, t.nombre, t.referencia, t.fecha, t.valida_hasta,
    coalesce(t.valida_hasta < current_date, false), t.credito_dias, t.entrega_dias, t.transporte,
    t.subtotal, t.flete, t.total, t.cotizadas, t.solicitadas, t.es_completa,
    coalesce(t.es_completa and t.total = t.minimo, false), t.elegida, t.motivo_eleccion
  from totales t
  order by t.nombre, t.id;
end;
$$;

create function public.elegir_cotizacion(p_cotizacion uuid, p_motivo text default null)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_requisicion uuid;
  v_mas_barata boolean;
  v_motivo text := nullif(btrim(p_motivo), '');
begin
  select c.requisicion_id into v_requisicion from public.cotizaciones c where c.id = p_cotizacion;
  perform interno.bloquear_requisicion_para_cotizar(v_requisicion);
  select c.mas_barata into v_mas_barata from public.comparativo_cotizaciones(v_requisicion) c
  where c.cotizacion_id = p_cotizacion;
  perform interno.exigir(v_mas_barata is not null, 'La cotización ya no existe');
  perform interno.exigir(v_mas_barata or v_motivo is not null,
    'Indica por qué eliges una cotización que no es la más barata (crédito, entrega, transporte…)');

  update public.cotizaciones
  set elegida = false, motivo_eleccion = null, elegida_por = null, elegida_en = null
  where requisicion_id = v_requisicion and elegida and id <> p_cotizacion;
  update public.cotizaciones
  set elegida = true, motivo_eleccion = v_motivo, elegida_por = auth.uid(), elegida_en = now()
  where id = p_cotizacion;
end;
$$;

-- Guarda la oferta y sus líneas en una sola transacción.
create function public.guardar_cotizacion(
  p_requisicion uuid, p_datos jsonb, p_lineas jsonb, p_cotizacion uuid default null)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_id uuid;
  v_datos public.cotizaciones;
begin
  perform interno.bloquear_requisicion_para_cotizar(p_requisicion);
  v_datos := jsonb_populate_record(null::public.cotizaciones, p_datos);
  if p_cotizacion is null then
    insert into public.cotizaciones (requisicion_id, proveedor_id, referencia, fecha, valida_hasta,
      credito_dias, entrega_dias, transporte, costo_transporte_usd, notas)
    values (p_requisicion, v_datos.proveedor_id, v_datos.referencia, coalesce(v_datos.fecha, current_date),
      v_datos.valida_hasta, v_datos.credito_dias, v_datos.entrega_dias, v_datos.transporte,
      v_datos.costo_transporte_usd, v_datos.notas)
    returning id into v_id;
  else
    update public.cotizaciones
    set proveedor_id = v_datos.proveedor_id, referencia = v_datos.referencia, fecha = v_datos.fecha,
      valida_hasta = v_datos.valida_hasta, credito_dias = v_datos.credito_dias,
      entrega_dias = v_datos.entrega_dias, transporte = v_datos.transporte,
      costo_transporte_usd = v_datos.costo_transporte_usd, notas = v_datos.notas
    where id = p_cotizacion and requisicion_id = p_requisicion
    returning id into v_id;
    perform interno.exigir(v_id is not null, 'La cotización no pertenece a esta requisición');
  end if;

  delete from public.cotizacion_lineas cl
  where cl.cotizacion_id = v_id and not exists (
    select 1 from jsonb_to_recordset(p_lineas) as l(linea_id uuid) where l.linea_id = cl.linea_id
  );
  insert into public.cotizacion_lineas as cl (cotizacion_id, linea_id, precio_unitario, notas)
  select v_id, l.linea_id, l.precio_unitario, l.notas
  from jsonb_to_recordset(p_lineas) as l(linea_id uuid, precio_unitario numeric, notas text)
  on conflict (cotizacion_id, linea_id) do update
  set precio_unitario = excluded.precio_unitario, notas = coalesce(excluded.notas, cl.notas)
  where (cl.precio_unitario, cl.notas) is distinct from
        (excluded.precio_unitario, coalesce(excluded.notas, cl.notas));
  return v_id;
end;
$$;

revoke all on function public.comparativo_cotizaciones(uuid), public.elegir_cotizacion(uuid, text),
  public.guardar_cotizacion(uuid, jsonb, jsonb, uuid) from public, anon, service_role;
grant execute on function public.comparativo_cotizaciones(uuid), public.elegir_cotizacion(uuid, text),
  public.guardar_cotizacion(uuid, jsonb, jsonb, uuid) to authenticated;

create or replace function public.marcar_requisicion_comprada(
  p_requisicion uuid, p_numero_oc text, p_proveedor uuid, p_lineas jsonb default '[]'::jsonb)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_r public.requisiciones;
  v_elegida public.cotizaciones;
  v_l jsonb;
  v_linea public.requisicion_lineas;
  v_precio numeric;
begin
  select * into v_r from public.requisiciones where id = p_requisicion for update;
  perform interno.exigir(v_r.id is not null, 'La requisición no existe');
  perform interno.exigir_proyecto_activo(v_r.proyecto_id);
  perform interno.exigir(interno.tiene_rol(v_r.proyecto_id, array['compras']::public.rol_proyecto[]),
    'Solo el área de compras registra la compra', '42501');
  perform interno.exigir(v_r.estado = 'aprobada', 'Solo se compra una requisición aprobada');
  perform interno.exigir(length(trim(coalesce(p_numero_oc, ''))) > 0, 'Indica el número de orden de compra');
  perform interno.exigir(p_proveedor is not null, 'Indica el proveedor');

  select * into v_elegida from public.cotizaciones where requisicion_id = p_requisicion and elegida;
  perform interno.exigir(v_elegida.id is null or v_elegida.proveedor_id = p_proveedor,
    'La orden debe ir al proveedor de la cotización elegida; cambia la elección si compras a otro');

  for v_l in
    with indicadas as (
      select value as datos from jsonb_array_elements(coalesce(p_lineas, '[]'::jsonb))
    )
    select i.datos from indicadas i
    union all
    select jsonb_build_object('linea_id', cl.linea_id)
    from public.cotizacion_lineas cl
    where cl.cotizacion_id = v_elegida.id and not exists (
      select 1 from indicadas i where (i.datos ->> 'linea_id')::uuid = cl.linea_id
    )
  loop
    select * into v_linea from public.requisicion_lineas
    where id = (v_l ->> 'linea_id')::uuid and requisicion_id = p_requisicion;
    perform interno.exigir(v_linea.id is not null, 'Una línea no pertenece a esta requisición');
    if nullif(v_l ->> 'cantidad_comprada', '') is not null then
      perform interno.exigir((v_l ->> 'cantidad_comprada')::numeric >= 0, 'Cantidad comprada inválida');
      update public.requisicion_lineas
      set cantidad_comprada_base = round((v_l ->> 'cantidad_comprada')::numeric * v_linea.factor, 4)
      where id = v_linea.id;
    end if;

    v_precio := nullif(v_l ->> 'precio_unitario', '')::numeric;
    if v_precio is null then
      select cl.precio_unitario into v_precio from public.cotizacion_lineas cl
      where cl.cotizacion_id = v_elegida.id and cl.linea_id = v_linea.id;
    end if;
    if v_precio is not null then
      perform interno.exigir(v_precio >= 0 and v_precio < 'Infinity'::numeric, 'Precio inválido');
      insert into public.requisicion_precios (linea_id, proyecto_id, precio_unitario_base)
      values (v_linea.id, v_r.proyecto_id, round(v_precio / v_linea.factor, 6));

      insert into public.material_proveedores (material_id, proveedor_id, sku, precio_lista, unidad, fecha_precio)
      values (v_linea.material_id, p_proveedor, null, v_precio, v_linea.unidad, current_date)
      on conflict on constraint material_proveedor_sku_unico do update
      set precio_lista = excluded.precio_lista, unidad = excluded.unidad, fecha_precio = excluded.fecha_precio;
    end if;
  end loop;

  update public.requisiciones
  set estado = 'comprada', numero_oc = trim(p_numero_oc), proveedor_id = p_proveedor,
      cotizacion_id = v_elegida.id, comprada_por = auth.uid(), comprada_en = now()
  where id = p_requisicion;
end;
$$;

revoke all on function public.marcar_requisicion_comprada(uuid, text, uuid, jsonb) from public, anon, service_role;
grant execute on function public.marcar_requisicion_comprada(uuid, text, uuid, jsonb) to authenticated;

create or replace function public.estado_presupuesto_frentes(p_proyecto uuid)
returns table (
  frente_id uuid, frente text, tipo text, orden integer, activo boolean,
  asignado_usd numeric, ejecutado_usd numeric, comprometido_usd numeric,
  por_comprar_usd numeric, consumido_usd numeric, saldo_proyectado_usd numeric,
  lineas_sin_precio integer, lineas_estimadas integer
)
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform interno.exigir(interno.puede_ver_presupuesto_frentes(p_proyecto),
    'No tienes acceso al presupuesto por frente. Se requiere el permiso «ver costos».', '42501');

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
  from montos m
  where m.id is not null or m.ejecutado <> 0 or m.comprometido <> 0 or m.por_comprar <> 0 or m.sin_precio <> 0 or m.estimadas <> 0
  order by m.id is null, m.orden, m.nombre, m.id;
end;
$$;

revoke all on function public.estado_presupuesto_frentes(uuid) from public, anon, service_role;
grant execute on function public.estado_presupuesto_frentes(uuid) to authenticated;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.cotizaciones, public.cotizacion_lineas;
  end if;
end;
$$;
