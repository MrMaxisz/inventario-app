-- Fase 4 · Presupuesto de materiales por nivel o frente.
create table public.frente_montos (
  frente_id uuid primary key references public.frentes (id) on delete cascade,
  proyecto_id uuid not null references public.proyectos (id),
  materiales_usd numeric(14, 2) not null default 0 check (materiales_usd >= 0),
  actualizado_en timestamptz not null default now(),
  actualizado_por uuid references public.perfiles (id)
);
create index frente_montos_proyecto_idx on public.frente_montos (proyecto_id);

create function interno.frente_monto_antes()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.frentes f where f.id = new.frente_id and f.proyecto_id = new.proyecto_id
  ) then
    raise exception 'El frente no es de este proyecto';
  end if;
  if tg_op = 'UPDATE' and (new.frente_id <> old.frente_id or new.proyecto_id <> old.proyecto_id) then
    raise exception 'El monto no cambia de frente ni de proyecto';
  end if;
  new.actualizado_en := now();
  new.actualizado_por := auth.uid();
  return new;
end;
$$;

create function interno.puede_ver_presupuesto_frentes(p_proyecto uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select interno.puede_ver_costos(p_proyecto)
    and (interno.es_admin()
         or not interno.tiene_rol(p_proyecto, array['residente', 'bodeguero']::public.rol_proyecto[]))
$$;

revoke all on function interno.frente_monto_antes() from public, anon, authenticated;
revoke all on function interno.puede_ver_presupuesto_frentes(uuid) from public, anon;
grant execute on function interno.puede_ver_presupuesto_frentes(uuid) to authenticated;

create trigger frente_monto_antes
  before insert or update on public.frente_montos
  for each row execute function interno.frente_monto_antes();
create trigger auditar
  after insert or update or delete on public.frente_montos
  for each row execute function interno.auditar();

alter table public.frente_montos enable row level security;
revoke all on public.frente_montos from public, anon, authenticated;
grant select on public.frente_montos to authenticated;
grant insert (frente_id, proyecto_id, materiales_usd) on public.frente_montos to authenticated;
-- El upsert vuelve a enviar las claves. El trigger impide cambiarlas.
grant update (frente_id, proyecto_id, materiales_usd) on public.frente_montos to authenticated;

create policy frente_montos_leer on public.frente_montos for select to authenticated
  using (interno.puede_ver_presupuesto_frentes(proyecto_id));
create policy frente_montos_crear on public.frente_montos for insert to authenticated
  with check (interno.edita_presupuesto(proyecto_id));
create policy frente_montos_editar on public.frente_montos for update to authenticated
  using (interno.edita_presupuesto(proyecto_id)) with check (interno.edita_presupuesto(proyecto_id));

-- Los cambios de monto tampoco se exponen a través de la bitácora.
create policy bitacora_frente_montos_leer on public.bitacora as restrictive for select to authenticated
  using (tabla <> 'frente_montos' or interno.puede_ver_presupuesto_frentes(proyecto_id));

create function public.estado_presupuesto_frentes(p_proyecto uuid)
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
      -- Lo aprobado aún no tiene precio negociado (se captura con la orden de
      -- compra): se estima con el costo promedio actual del material en el proyecto.
      sum(rl.cantidad_base * coalesce(rp.precio_unitario_base, nullif(sc.costo_promedio, 0)))
        filter (where r.estado = 'aprobada') as por_comprar,
      (count(*) filter (where rp.linea_id is null
                          and (r.estado = 'comprada' or nullif(sc.costo_promedio, 0) is null)))::integer as sin_precio,
      (count(*) filter (where r.estado = 'aprobada' and rp.linea_id is null
                          and nullif(sc.costo_promedio, 0) is not null))::integer as estimadas
    from public.requisiciones r
    join public.requisicion_lineas rl on rl.requisicion_id = r.id
    left join public.requisicion_precios rp on rp.linea_id = rl.id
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
    alter publication supabase_realtime add table public.frente_montos;
  end if;
end;
$$;
