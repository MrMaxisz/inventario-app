-- Indicadores (KPI) por área. Usa los proyectos, usuarios y movimientos ficticios
-- de 10_pruebas_flujos.sql.
\set ON_ERROR_STOP on
begin;

create temp table kpi (quien text primary key, datos jsonb);
grant all on kpi to authenticated;

-- ---------------------------------------------------------------------------
-- Gerente con «ver costos»: todas las áreas, con montos
-- ---------------------------------------------------------------------------
select pruebas.usuario('gerente');
set role authenticated;
insert into kpi values ('gerente', public.indicadores_proyecto(pruebas.v('pa'), current_date - 30, current_date));
select pruebas.ok('trae las cinco áreas',
  (select datos ?& array['compras', 'bodega', 'obra', 'herramientas', 'transporte'] from kpi where quien = 'gerente'));
select pruebas.ok('el gerente ve montos',
  (select (datos ->> 've_costos')::boolean and datos -> 'obra' ? 'consumo_usd' and datos -> 'compras' ? 'recibido_usd'
   from kpi where quien = 'gerente'));
select pruebas.ok('el consumo acumulado coincide con el reporte de costos',
  (select (datos -> 'obra' ->> 'consumo_acumulado_usd')::numeric from kpi where quien = 'gerente')
  = (select round(consumido_usd, 2) from public.v_costos_proyecto where proyecto_id = pruebas.v('pa')));
select pruebas.ok('el valor en bodega coincide con el reporte de costos',
  (select (datos -> 'bodega' ->> 'valor_bodega_usd')::numeric from kpi where quien = 'gerente')
  = (select round(existencia_usd, 2) from public.v_costos_proyecto where proyecto_id = pruebas.v('pa')));
select pruebas.ok('bajo mínimo coincide con Existencias',
  (select (datos -> 'bodega' ->> 'bajo_minimo')::int from kpi where quien = 'gerente')
  = (select count(*) from public.v_existencias where proyecto_id = pruebas.v('pa') and bajo_minimo));
select pruebas.ok('cuenta las herramientas del proyecto',
  (select (datos -> 'herramientas' ->> 'asignadas')::int from kpi where quien = 'gerente')
  = (select count(*) from public.herramientas where proyecto_id = pruebas.v('pa')));
select pruebas.ok('cuenta las salidas del periodo sin las revertidas',
  (select (datos -> 'bodega' ->> 'salidas')::int from kpi where quien = 'gerente')
  = (select count(*) from public.movimientos m where m.proyecto_id = pruebas.v('pa') and m.tipo = 'salida'
       and m.fecha >= (current_date - 30)::timestamp at time zone 'America/El_Salvador'
       and not exists (select 1 from public.movimientos x where x.movimiento_revertido_id = m.id)));
select pruebas.ok('un rango sin movimientos da cero salidas',
  (public.indicadores_proyecto(pruebas.v('pa'), date '2000-01-01', date '2000-01-31') -> 'bodega' ->> 'salidas')::int = 0);
select pruebas.falla('rechaza un rango al revés',
  format('select public.indicadores_proyecto(%L, current_date, current_date - 1)', pruebas.v('pa')), 'rango de fechas');
reset role;

-- ---------------------------------------------------------------------------
-- Sin «ver costos»: solo cantidades y tiempos
-- ---------------------------------------------------------------------------
select pruebas.usuario('lectura');
set role authenticated;
insert into kpi values ('lectura', public.indicadores_proyecto(pruebas.v('pa'), current_date - 30, current_date));
select pruebas.ok('lectura no ve montos',
  (select not (datos ->> 've_costos')::boolean
          and not (datos -> 'obra' ? 'consumo_usd') and not (datos -> 'bodega' ? 'valor_bodega_usd')
          and not (datos -> 'compras' ? 'recibido_usd') and not (datos -> 'obra' ? 'imprevistos_abiertos')
   from kpi where quien = 'lectura'));
select pruebas.ok('lectura no ve cotizaciones ni presupuesto por nivel',
  (select not (datos -> 'compras' ? 'cotizaciones_promedio') and not (datos -> 'obra' ? 'frentes_excedidos')
   from kpi where quien = 'lectura'));
select pruebas.ok('lectura sí ve las cantidades',
  (select (datos -> 'bodega' ->> 'salidas') = (select datos -> 'bodega' ->> 'salidas' from kpi where quien = 'gerente')
   from kpi where quien = 'lectura'));
reset role;

-- ---------------------------------------------------------------------------
-- Quién no puede pedirlos
-- ---------------------------------------------------------------------------
select pruebas.usuario('externo');
set role authenticated;
select pruebas.falla('alguien de otro proyecto no los ve',
  format('select public.indicadores_proyecto(%L, current_date - 30, current_date)', pruebas.v('pa')), 'No tienes acceso');
reset role;

with nuevo as (
  insert into auth.users (email, raw_user_meta_data)
  values ('transporte-kpi@demo.test', '{"nombre":"Transporte KPI Demo"}') returning id
)
select pruebas.guardar('transporte_kpi', id) from nuevo;
select pruebas.usuario('admin');
set role authenticated;
insert into public.proyecto_miembros (proyecto_id, usuario_id, rol)
values (pruebas.v('pa'), pruebas.v('transporte_kpi'), 'transporte');
reset role;
select pruebas.usuario('transporte_kpi');
set role authenticated;
select pruebas.falla('el rol transporte no ve indicadores',
  format('select public.indicadores_proyecto(%L, current_date - 30, current_date)', pruebas.v('pa')), 'no incluye reportes');
reset role;

select count(*) filter (where ok) as aprobadas, count(*) filter (where not ok) as fallidas from pruebas.resultados;
select nombre, detalle from pruebas.resultados where not ok order by n;
do $$
declare
  v_fallas text;
begin
  select string_agg(nombre || ': ' || coalesce(detalle, 'resultado inesperado'), E'\n' order by n)
  into v_fallas from pruebas.resultados where not ok;
  if v_fallas is not null then raise exception E'Fallaron pruebas de indicadores:\n%', v_fallas; end if;
end;
$$;
rollback;
