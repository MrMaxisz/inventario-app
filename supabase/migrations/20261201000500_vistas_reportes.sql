-- =============================================================================
-- Migración 5 de 5 · Vistas para pantallas y reportes.
-- Todas usan security_invoker: cada usuario ve en ellas solo lo que RLS le
-- permite. Las vistas de costos quedan vacías para quien no ve costos.
-- =============================================================================

-- Fechas como "hoy" y "vencida" se calculan con la hora de El Salvador.
do $$
begin
  execute format('alter database %I set timezone to %L', current_database(), 'America/El_Salvador');
end;
$$;

-- Cada línea de movimiento con su "concepto" (en una reversión, el tipo original).
create view public.v_lineas_movimiento with (security_invoker = true) as
select
  ml.id                 as linea_id,
  mv.id                 as movimiento_id,
  mv.numero,
  mv.proyecto_id,
  mv.fecha,
  mv.tipo,
  coalesce(orig.tipo, mv.tipo) as concepto,
  ml.material_id,
  ml.cantidad,
  ml.unidad,
  ml.factor,
  ml.delta_base
from public.movimiento_lineas ml
join public.movimientos mv on mv.id = ml.movimiento_id
left join public.movimientos orig on orig.id = mv.movimiento_revertido_id;

-- Kardex: historial por material con saldo acumulado (unidad base).
create view public.v_kardex with (security_invoker = true) as
select
  l.linea_id,
  l.movimiento_id,
  l.numero,
  l.proyecto_id,
  l.fecha,
  l.tipo,
  l.concepto,
  l.material_id,
  m.codigo,
  m.descripcion,
  m.unidad_base,
  l.cantidad,
  l.unidad,
  l.delta_base,
  sum(l.delta_base) over (
    partition by l.proyecto_id, l.material_id
    order by l.fecha, l.numero, l.linea_id) as saldo_base,
  mv.registrado_por,
  reg.nombre                              as registrado_por_nombre,
  coalesce(per.nombre, mv.persona_nombre) as persona,
  coalesce(pv.nombre, cu.proveedor_texto) as proveedor,
  mv.documento_tipo,
  mv.documento_numero,
  mv.numero_oc,
  mv.destino,
  mv.ubicacion_obra,
  mv.motivo,
  mv.requiere_revision,
  mv.movimiento_revertido_id,
  mv.comprobante_ruta
from public.v_lineas_movimiento l
join public.movimientos mv on mv.id = l.movimiento_id
join public.materiales m on m.id = l.material_id
left join public.perfiles reg on reg.id = mv.registrado_por
left join public.perfiles per on per.id = mv.persona_usuario_id
left join public.proveedores pv on pv.id = mv.proveedor_id
left join public.compras_urgentes cu on cu.id = mv.compra_urgente_id;

-- Costo de cada línea del kardex (solo quien ve costos).
create view public.v_kardex_costo with (security_invoker = true) as
select
  c.linea_id,
  c.proyecto_id,
  c.costo_unitario_base,
  c.valor,
  c.costo_estimado,
  v.costo_nuevo  as costo_real,
  v.delta_valor  as ajuste_valorizacion
from public.movimiento_lineas_costo c
left join public.valorizaciones v on v.linea_id = c.linea_id;

-- Existencias por proyecto (sin costos).
create view public.v_existencias with (security_invoker = true) as
select
  s.proyecto_id,
  s.material_id,
  m.codigo,
  m.descripcion,
  m.categoria,
  m.unidad_base,
  s.cantidad,
  m.stock_minimo,
  (s.cantidad < m.stock_minimo) as bajo_minimo,
  s.actualizado_en
from public.saldos s
join public.materiales m on m.id = s.material_id;

-- Valor de las existencias (solo quien ve costos).
create view public.v_existencias_valor with (security_invoker = true) as
select
  sc.proyecto_id,
  sc.material_id,
  sc.valor,
  sc.costo_promedio
from public.saldos_costo sc;

-- Cantidades recibidas, consumidas y en existencia por material (sin costos).
-- Consumido = salidas a obra − devoluciones. Sirve para el reporte de proyecto archivado.
create view public.v_consumo_material with (security_invoker = true) as
select
  l.proyecto_id,
  l.material_id,
  m.codigo,
  m.descripcion,
  m.categoria,
  m.unidad_base,
  coalesce(sum(l.delta_base) filter (where l.concepto in ('carga_inicial', 'entrada', 'compra_urgente')), 0) as recibido,
  coalesce(-sum(l.delta_base) filter (where l.concepto in ('salida', 'devolucion')), 0) as consumido,
  coalesce(-sum(l.delta_base) filter (where l.concepto = 'traslado'), 0) as trasladado,
  coalesce(sum(l.delta_base) filter (where l.concepto = 'ajuste'), 0) as ajustes,
  sum(l.delta_base) as existencia
from public.v_lineas_movimiento l
join public.materiales m on m.id = l.material_id
group by l.proyecto_id, l.material_id, m.codigo, m.descripcion, m.categoria, m.unidad_base;

-- Costos por material: recibido, consumido, trasladado, ajustes y existencia (USD).
-- Se cumple: existencia ≈ recibido − consumido − trasladado + ajustes
-- (diferencias de centavos por redondeo al vaciar un saldo).
create view public.v_costos_material with (security_invoker = true) as
with partes as (
  select
    l.proyecto_id,
    l.material_id,
    case when l.concepto in ('carga_inicial', 'entrada', 'compra_urgente') then c.valor else 0 end as recibido,
    case when l.concepto in ('salida', 'devolucion') then -c.valor else 0 end as consumido,
    case when l.concepto = 'traslado' then -c.valor else 0 end as trasladado,
    case when l.concepto = 'ajuste' then c.valor else 0 end as ajustes
  from public.v_lineas_movimiento l
  join public.movimiento_lineas_costo c on c.linea_id = l.linea_id
  union all
  -- Costo real registrado después por Compras.
  select
    v.proyecto_id,
    ml.material_id,
    v.delta_valor,
    case when v.aplicado_a = 'consumo' then v.delta_valor else 0 end,
    0,
    0
  from public.valorizaciones v
  join public.movimiento_lineas ml on ml.id = v.linea_id
)
select
  p.proyecto_id,
  p.material_id,
  m.codigo,
  m.descripcion,
  m.categoria,
  round(sum(p.recibido), 2)   as recibido_usd,
  round(sum(p.consumido), 2)  as consumido_usd,
  round(sum(p.trasladado), 2) as trasladado_usd,
  round(sum(p.ajustes), 2)    as ajustes_usd,
  round(coalesce(max(sc.valor), 0), 2) as existencia_usd
from partes p
join public.materiales m on m.id = p.material_id
left join public.saldos_costo sc on sc.proyecto_id = p.proyecto_id and sc.material_id = p.material_id
group by p.proyecto_id, p.material_id, m.codigo, m.descripcion, m.categoria;

-- Resumen de costos por proyecto, contra presupuesto (solo quien ve costos).
create view public.v_costos_proyecto with (security_invoker = true) as
select
  pr.id      as proyecto_id,
  pr.codigo,
  pr.nombre,
  pr.estado,
  pre.monto_usd as presupuesto_usd,
  coalesce(sum(cm.recibido_usd), 0)   as recibido_usd,
  coalesce(sum(cm.consumido_usd), 0)  as consumido_usd,
  coalesce(sum(cm.trasladado_usd), 0) as trasladado_usd,
  coalesce(sum(cm.ajustes_usd), 0)    as ajustes_usd,
  coalesce(sum(cm.existencia_usd), 0) as existencia_usd,
  case when pre.monto_usd > 0
       then round(100 * coalesce(sum(cm.consumido_usd), 0) / pre.monto_usd, 1) end as consumido_pct_presupuesto
from public.proyectos pr
join public.v_costos_material cm on cm.proyecto_id = pr.id
left join public.presupuestos pre on pre.proyecto_id = pr.id
group by pr.id, pr.codigo, pr.nombre, pr.estado, pre.monto_usd;

-- Estado actual de cada herramienta, con su préstamo abierto si lo tiene.
create view public.v_herramientas with (security_invoker = true) as
select
  h.id,
  h.codigo,
  h.nombre,
  h.marca,
  h.modelo,
  h.serie,
  h.estado,
  h.proyecto_id,
  pr.nombre                                as proyecto_nombre,
  pa.id                                    as prestamo_id,
  coalesce(resp.nombre, pa.responsable_nombre) as responsable,
  pa.entregado_en,
  pa.devolver_antes_de,
  coalesce(pa.devolver_antes_de < current_date, false) as vencida
from public.herramientas h
left join public.proyectos pr on pr.id = h.proyecto_id
left join lateral (
  select p.*
  from public.prestamos p
  where p.herramienta_id = h.id
    and not exists (select 1 from public.devoluciones d where d.prestamo_id = p.id)
  order by p.entregado_en desc
  limit 1
) pa on true
left join public.perfiles resp on resp.id = pa.responsable_usuario_id;

-- Historial de préstamos: a quién, cuándo salió, cuándo volvió y en qué estado.
create view public.v_prestamos with (security_invoker = true) as
select
  p.id                                       as prestamo_id,
  p.herramienta_id,
  h.codigo,
  h.nombre                                   as herramienta,
  p.proyecto_id,
  coalesce(resp.nombre, p.responsable_nombre) as responsable,
  ent.nombre                                 as entregado_por,
  p.entregado_en,
  p.devolver_antes_de,
  d.devuelto_en,
  rec.nombre                                 as recibido_por,
  d.condicion,
  coalesce(d.notas, p.notas)                 as notas,
  (d.id is null and p.devolver_antes_de < current_date) as vencida
from public.prestamos p
join public.herramientas h on h.id = p.herramienta_id
left join public.devoluciones d on d.prestamo_id = p.id
left join public.perfiles resp on resp.id = p.responsable_usuario_id
left join public.perfiles ent on ent.id = p.entregado_por
left join public.perfiles rec on rec.id = d.recibido_por;

revoke all on all tables in schema public from anon;
grant select on
  public.v_lineas_movimiento, public.v_kardex, public.v_kardex_costo, public.v_existencias,
  public.v_existencias_valor, public.v_consumo_material, public.v_costos_material,
  public.v_costos_proyecto, public.v_herramientas, public.v_prestamos
  to authenticated;
