-- =============================================================================
-- Fase 6 · Indicadores de rendimiento (KPI) por área.
--
-- indicadores_proyecto(proyecto, desde, hasta) devuelve, en un solo jsonb, los
-- indicadores de Compras, Bodega, Obra, Herramientas y Transporte de un proyecto
-- en un rango de fechas (días de El Salvador, ambos incluidos). Los valores «al
-- día de hoy» (atrasos, bajo mínimo, préstamos vencidos) no dependen del rango.
--
-- Todo sale de datos que la app ya registra: no hay metas ni límites fijos.
-- Montos, imprevistos y presupuesto por nivel solo con «ver costos»; cotizaciones
-- y niveles con las mismas reglas que sus pantallas. Lo que la persona no puede
-- ver vuelve como null. El rol transporte no ve reportes.
-- =============================================================================

create or replace function public.indicadores_proyecto(p_proyecto uuid, p_desde date, p_hasta date)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_zona   constant text := 'America/El_Salvador';
  v_ini    timestamptz;
  v_fin    timestamptz;
  v_hoy    date := (now() at time zone 'America/El_Salvador')::date;
  v_dias   integer;
  v_costos boolean;
  v_cotiz  boolean;
  v_frentes boolean;
  v_compras jsonb;
  v_bodega jsonb;
  v_obra jsonb;
  v_herr jsonb;
  v_transp jsonb;
  v_valor_bodega numeric;
  v_consumo numeric;
  v_consumo_total numeric;
  v_presupuesto numeric;
begin
  perform interno.exigir(
    interno.es_admin() or p_proyecto in (select interno.mis_proyectos()),
    'No tienes acceso a este proyecto', '42501');
  perform interno.exigir(
    interno.es_admin() or not interno.tiene_rol(p_proyecto, array['transporte']::public.rol_proyecto[]),
    'Tu rol no incluye reportes', '42501');
  perform interno.exigir(
    p_desde is not null and p_hasta is not null and p_desde <= p_hasta and p_hasta - p_desde <= 3660,
    'El rango de fechas no es válido (máximo 10 años)', '22023');

  v_ini := p_desde::timestamp at time zone v_zona;
  v_fin := (p_hasta + 1)::timestamp at time zone v_zona;
  v_dias := p_hasta - p_desde + 1;
  v_costos := interno.puede_ver_costos(p_proyecto);
  v_cotiz := interno.puede_ver_cotizaciones(p_proyecto);
  v_frentes := interno.puede_ver_presupuesto_frentes(p_proyecto);

  -- ---------------------------------------------------------------- Compras
  select jsonb_build_object(
    'enviadas', (select count(*) from public.requisiciones r
                 where r.proyecto_id = p_proyecto and r.enviada_en >= v_ini and r.enviada_en < v_fin),
    'decididas', count(*),
    'horas_aprobacion', round(avg(extract(epoch from d.decidido_en - d.enviada_en) / 3600)::numeric, 1),
    'pct_rechazo', round(100.0 * count(*) filter (where d.estado = 'rechazada') / nullif(count(*), 0), 1)
  )
  into v_compras
  from public.requisiciones d
  where d.proyecto_id = p_proyecto and d.decidido_en >= v_ini and d.decidido_en < v_fin
    and d.enviada_en is not null;

  v_compras := v_compras || (
    select jsonb_build_object(
      'compradas', count(*),
      'dias_compra', round(avg(extract(epoch from r.comprada_en - r.decidido_en) / 86400)::numeric, 1))
    from public.requisiciones r
    where r.proyecto_id = p_proyecto and r.comprada_en >= v_ini and r.comprada_en < v_fin
      and r.decidido_en is not null);

  v_compras := v_compras || (
    select jsonb_build_object(
      'recibidas', count(*),
      'dias_ciclo', round(avg(extract(epoch from r.recibida_en - r.enviada_en) / 86400)
                          filter (where r.enviada_en is not null)::numeric, 1),
      'con_fecha_necesaria', count(*) filter (where r.necesaria_para is not null),
      'pct_a_tiempo', round(100.0 * count(*) filter (
                        where r.necesaria_para is not null
                          and (r.recibida_en at time zone v_zona)::date <= r.necesaria_para)
                      / nullif(count(*) filter (where r.necesaria_para is not null), 0), 1))
    from public.requisiciones r
    where r.proyecto_id = p_proyecto and r.recibida_en >= v_ini and r.recibida_en < v_fin);

  v_compras := v_compras || jsonb_build_object(
    'atrasadas', (select count(*) from public.requisiciones r
                  where r.proyecto_id = p_proyecto and r.estado in ('enviada', 'aprobada', 'comprada')
                    and r.necesaria_para < v_hoy),
    'urgentes', (select count(*) from public.compras_urgentes c
                 where c.proyecto_id = p_proyecto and c.estado <> 'rechazada'
                   and c.fecha_compra between p_desde and p_hasta));

  if v_costos then
    v_compras := v_compras || (
      select jsonb_build_object(
        'recibido_usd', round(coalesce(sum(c.valor), 0), 2),
        'urgente_usd', round(coalesce(sum(c.valor) filter (where coalesce(o.tipo, m.tipo) = 'compra_urgente'), 0), 2),
        'pct_urgente', round(100 * sum(c.valor) filter (where coalesce(o.tipo, m.tipo) = 'compra_urgente')
                             / nullif(sum(c.valor), 0), 1))
      from public.movimientos m
      left join public.movimientos o on o.id = m.movimiento_revertido_id
      join public.movimiento_lineas l on l.movimiento_id = m.id
      join public.movimiento_lineas_costo c on c.linea_id = l.id
      where m.proyecto_id = p_proyecto and m.fecha >= v_ini and m.fecha < v_fin
        and coalesce(o.tipo, m.tipo) in ('entrada', 'compra_urgente'));
  end if;

  if v_cotiz then
    v_compras := v_compras || (
      select jsonb_build_object(
        'cotizaciones_promedio', round(avg(q.n)::numeric, 1),
        'pct_dos_cotizaciones', round(100.0 * count(*) filter (where q.n >= 2) / nullif(count(*), 0), 1))
      from (
        select (select count(*) from public.cotizaciones co where co.requisicion_id = r.id) as n
        from public.requisiciones r
        where r.proyecto_id = p_proyecto and r.comprada_en >= v_ini and r.comprada_en < v_fin
      ) q);
  end if;

  -- ----------------------------------------------------------------- Bodega
  with movs as (
    select m.id, m.tipo
    from public.movimientos m
    where m.proyecto_id = p_proyecto and m.fecha >= v_ini and m.fecha < v_fin
      and m.tipo <> 'reversion'
      and not exists (select 1 from public.movimientos x where x.movimiento_revertido_id = m.id)
  )
  select jsonb_build_object(
    'entradas', count(*) filter (where tipo = 'entrada'),
    'entradas_con_diferencias', count(*) filter (
      where tipo = 'entrada' and exists (select 1 from public.entrada_diferencias e where e.movimiento_id = movs.id)),
    'pct_recepcion_exacta', round(100.0 * count(*) filter (
      where tipo = 'entrada' and not exists (select 1 from public.entrada_diferencias e where e.movimiento_id = movs.id))
      / nullif(count(*) filter (where tipo = 'entrada'), 0), 1),
    'salidas', count(*) filter (where tipo = 'salida'),
    'devoluciones', count(*) filter (where tipo = 'devolucion'),
    'ajustes', count(*) filter (where tipo = 'ajuste'))
  into v_bodega
  from movs;

  v_bodega := v_bodega || jsonb_build_object(
    'reversiones', (select count(*) from public.movimientos m
                    where m.proyecto_id = p_proyecto and m.tipo = 'reversion'
                      and m.fecha >= v_ini and m.fecha < v_fin),
    'sin_revisar', (select count(*) from public.movimientos m
                    where m.proyecto_id = p_proyecto and m.requiere_revision
                      and not exists (select 1 from public.revisiones_entrada r where r.movimiento_id = m.id)
                      and not exists (select 1 from public.movimientos x where x.movimiento_revertido_id = m.id)),
    'con_existencia', (select count(*) from public.saldos s where s.proyecto_id = p_proyecto and s.cantidad > 0),
    'bajo_minimo', (select count(*) from public.saldos s join public.materiales ma on ma.id = s.material_id
                    where s.proyecto_id = p_proyecto and s.cantidad < ma.stock_minimo),
    'agotados', (select count(*) from public.saldos s join public.materiales ma on ma.id = s.material_id
                 where s.proyecto_id = p_proyecto and s.cantidad <= 0 and ma.stock_minimo > 0));

  if v_costos then
    select coalesce(sum(sc.valor), 0) into v_valor_bodega
    from public.saldos_costo sc where sc.proyecto_id = p_proyecto;

    -- Consumo = salidas a obra menos devoluciones (el valor de una salida es negativo).
    select
      coalesce(-sum(c.valor) filter (where m.fecha >= v_ini and m.fecha < v_fin), 0),
      coalesce(-sum(c.valor), 0)
    into v_consumo, v_consumo_total
    from public.movimientos m
    left join public.movimientos o on o.id = m.movimiento_revertido_id
    join public.movimiento_lineas l on l.movimiento_id = m.id
    join public.movimiento_lineas_costo c on c.linea_id = l.id
    where m.proyecto_id = p_proyecto and m.fecha < v_fin
      and coalesce(o.tipo, m.tipo) in ('salida', 'devolucion');

    v_bodega := v_bodega || (
      select jsonb_build_object(
        'valor_bodega_usd', round(v_valor_bodega, 2),
        'ajustes_usd', round(coalesce(sum(c.valor) filter (where coalesce(o.tipo, m.tipo) = 'ajuste'), 0), 2),
        'pct_devolucion', round(100 * sum(c.valor) filter (where coalesce(o.tipo, m.tipo) = 'devolucion')
                                / nullif(-sum(c.valor) filter (where coalesce(o.tipo, m.tipo) = 'salida'), 0), 1),
        'dias_cobertura', case when v_consumo > 0 then round(v_valor_bodega / (v_consumo / v_dias), 0) end)
      from public.movimientos m
      left join public.movimientos o on o.id = m.movimiento_revertido_id
      join public.movimiento_lineas l on l.movimiento_id = m.id
      join public.movimiento_lineas_costo c on c.linea_id = l.id
      where m.proyecto_id = p_proyecto and m.fecha >= v_ini and m.fecha < v_fin
        and coalesce(o.tipo, m.tipo) in ('ajuste', 'salida', 'devolucion'));
  end if;

  -- ------------------------------------------------------------------- Obra
  select jsonb_build_object(
    'frentes_activos', (select count(*) from public.frentes f where f.proyecto_id = p_proyecto and f.activo),
    'salidas_con_nivel', count(*) filter (where m.frente_id is not null),
    'pct_salidas_con_nivel', case
      when exists (select 1 from public.frentes f where f.proyecto_id = p_proyecto)
      then round(100.0 * count(*) filter (where m.frente_id is not null) / nullif(count(*), 0), 1) end)
  into v_obra
  from public.movimientos m
  where m.proyecto_id = p_proyecto and m.tipo = 'salida' and m.fecha >= v_ini and m.fecha < v_fin
    and not exists (select 1 from public.movimientos x where x.movimiento_revertido_id = m.id);

  if v_costos then
    select pr.monto_usd into v_presupuesto from public.presupuestos pr where pr.proyecto_id = p_proyecto;
    v_obra := v_obra || jsonb_build_object(
      'consumo_usd', round(v_consumo, 2),
      'consumo_diario_usd', round(v_consumo / v_dias, 2),
      'consumo_acumulado_usd', round(v_consumo_total, 2),
      'presupuesto_usd', v_presupuesto,
      'pct_presupuesto', case when v_presupuesto > 0 then round(100 * v_consumo_total / v_presupuesto, 1) end,
      'imprevistos_nuevos', (select count(*) from public.imprevistos i
                             where i.proyecto_id = p_proyecto and i.fecha between p_desde and p_hasta),
      'imprevistos_abiertos', (select count(*) from public.imprevistos i
                               where i.proyecto_id = p_proyecto and i.estado = 'abierto'),
      'imprevistos_abiertos_usd', (select coalesce(sum(i.monto_estimado_usd), 0) from public.imprevistos i
                                   where i.proyecto_id = p_proyecto and i.estado = 'abierto'));
  end if;

  if v_frentes then
    v_obra := v_obra || (
      select jsonb_build_object(
        'frentes_con_monto', count(*) filter (where e.asignado_usd > 0),
        'frentes_excedidos', count(*) filter (where e.asignado_usd > 0 and e.consumido_usd > e.asignado_usd))
      from public.estado_presupuesto_frentes(p_proyecto) e
      where e.activo);
  end if;

  -- ----------------------------------------------------------- Herramientas
  select jsonb_build_object(
    'asignadas', count(*),
    'operativas', count(*) filter (where h.estado in ('disponible', 'prestada')),
    'prestadas', count(*) filter (where h.estado = 'prestada'),
    'fuera_de_servicio', count(*) filter (where h.estado in ('mantenimiento', 'danada', 'extraviada')),
    'pct_operativas', round(100.0 * count(*) filter (where h.estado in ('disponible', 'prestada'))
                            / nullif(count(*) filter (where h.estado <> 'baja'), 0), 1),
    'pct_uso', round(100.0 * count(*) filter (where h.estado = 'prestada')
                     / nullif(count(*) filter (where h.estado in ('disponible', 'prestada')), 0), 1))
  into v_herr
  from public.herramientas h
  where h.proyecto_id = p_proyecto;

  v_herr := v_herr || (
    select jsonb_build_object(
      'devueltas', count(*),
      'pct_devueltas_a_tiempo', round(100.0 * count(*) filter (
          where p.devolver_antes_de is not null and (d.devuelto_en at time zone v_zona)::date <= p.devolver_antes_de)
        / nullif(count(*) filter (where p.devolver_antes_de is not null), 0), 1),
      'devueltas_con_problema', count(*) filter (where d.condicion <> 'buena'),
      'dias_prestamo', round(avg(extract(epoch from d.devuelto_en - p.entregado_en) / 86400)::numeric, 1))
    from public.devoluciones d
    join public.prestamos p on p.id = d.prestamo_id
    where d.proyecto_id = p_proyecto and d.devuelto_en >= v_ini and d.devuelto_en < v_fin);

  v_herr := v_herr || jsonb_build_object(
    'prestamos_nuevos', (select count(*) from public.prestamos p
                         where p.proyecto_id = p_proyecto and p.entregado_en >= v_ini and p.entregado_en < v_fin),
    'vencidos', (select count(*) from public.prestamos p
                 where p.proyecto_id = p_proyecto and p.devolver_antes_de < v_hoy
                   and not exists (select 1 from public.devoluciones d where d.prestamo_id = p.id)),
    'solicitudes_pendientes', (select count(*) from public.solicitudes_herramienta s
                               where s.proyecto_id = p_proyecto and s.estado = 'pendiente'));

  v_herr := v_herr || (
    select jsonb_build_object(
      'solicitudes_atendidas', count(*),
      'horas_atencion', round(avg(extract(epoch from s.atendido_en - s.solicitado_en) / 3600)::numeric, 1),
      'pct_rechazadas', round(100.0 * count(*) filter (where s.estado = 'rechazada')
                              / nullif(count(*) filter (where s.estado in ('despachada', 'rechazada')), 0), 1))
    from public.solicitudes_herramienta s
    where s.proyecto_id = p_proyecto and s.estado in ('despachada', 'rechazada')
      and s.atendido_en >= v_ini and s.atendido_en < v_fin);

  -- -------------------------------------------------------------- Transporte
  with primera as (
    select rc.requisicion_id, min(rc.recogido_en) as recogido_en
    from public.recolecciones rc
    where rc.proyecto_id = p_proyecto
    group by rc.requisicion_id
  )
  select jsonb_build_object(
    'recolecciones', (select count(*) from public.recolecciones rc
                      where rc.proyecto_id = p_proyecto and rc.recogido_en >= v_ini and rc.recogido_en < v_fin),
    'dias_compra_a_recoleccion', (
      select round(avg(extract(epoch from pr.recogido_en - r.comprada_en) / 86400)::numeric, 1)
      from primera pr join public.requisiciones r on r.id = pr.requisicion_id
      where pr.recogido_en >= v_ini and pr.recogido_en < v_fin
        and r.comprada_en is not null and pr.recogido_en >= r.comprada_en),
    'horas_recoleccion_a_recepcion', (
      select round(avg(extract(epoch from r.recibida_en - pr.recogido_en) / 3600)::numeric, 1)
      from primera pr join public.requisiciones r on r.id = pr.requisicion_id
      where r.recibida_en >= v_ini and r.recibida_en < v_fin and r.recibida_en >= pr.recogido_en),
    'por_recoger', (select count(*) from public.requisiciones r
                    where r.proyecto_id = p_proyecto and r.estado = 'comprada'
                      and not exists (select 1 from public.recolecciones rc where rc.requisicion_id = r.id)))
  into v_transp;

  return jsonb_build_object(
    'desde', p_desde, 'hasta', p_hasta, 'dias', v_dias,
    've_costos', v_costos, 've_cotizaciones', v_cotiz, 've_presupuesto_frentes', v_frentes,
    'compras', v_compras, 'bodega', v_bodega, 'obra', v_obra,
    'herramientas', v_herr, 'transporte', v_transp);
end;
$$;

revoke all on function public.indicadores_proyecto(uuid, date, date) from public, anon;
grant execute on function public.indicadores_proyecto(uuid, date, date) to authenticated;
