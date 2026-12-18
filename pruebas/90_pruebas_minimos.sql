-- Mínimo de existencia por proyecto. Usa los proyectos, usuarios y materiales
-- ficticios de 10_pruebas_flujos.sql.
\set ON_ERROR_STOP on
begin;

-- Sin mínimo propio, la existencia usa el del catálogo.
select pruebas.ok('sin mínimo propio usa el del catálogo',
  (select stock_minimo = minimo_catalogo and not minimo_propio from public.v_existencias
   where proyecto_id = pruebas.v('pa') and material_id = pruebas.v('thhn')));

-- El bodeguero fija un mínimo mayor que la existencia: queda bajo mínimo solo en ese proyecto.
select pruebas.usuario('bodeguero');
set role authenticated;
select public.fijar_minimo_proyecto(pruebas.v('pa'), pruebas.v('thhn'),
  (select cantidad + 1 from public.saldos where proyecto_id = pruebas.v('pa') and material_id = pruebas.v('thhn')));
select pruebas.ok('el bodeguero fija el mínimo del proyecto',
  (select minimo_propio and bajo_minimo from public.v_existencias
   where proyecto_id = pruebas.v('pa') and material_id = pruebas.v('thhn')));
select pruebas.ok('el catálogo no cambia',
  (select m.stock_minimo = e.minimo_catalogo from public.materiales m
   join public.v_existencias e on e.material_id = m.id and e.proyecto_id = pruebas.v('pa')
   where m.id = pruebas.v('thhn')));
reset role;

select pruebas.ok('otro proyecto conserva el mínimo del catálogo',
  not exists (select 1 from public.v_existencias
              where proyecto_id <> pruebas.v('pa') and material_id = pruebas.v('thhn') and minimo_propio));

select pruebas.usuario('gerente');
set role authenticated;
select pruebas.ok('los indicadores cuentan el mínimo del proyecto',
  (public.indicadores_proyecto(pruebas.v('pa'), current_date - 30, current_date) -> 'bodega' ->> 'bajo_minimo')::int
  = (select count(*) from public.v_existencias where proyecto_id = pruebas.v('pa') and bajo_minimo));
-- Un mínimo de 0 quita el aviso aunque el catálogo tenga otro.
select public.fijar_minimo_proyecto(pruebas.v('pa'), pruebas.v('thhn'), 0);
select pruebas.ok('un mínimo de 0 quita el aviso',
  (select minimo_propio and not bajo_minimo and stock_minimo = 0 from public.v_existencias
   where proyecto_id = pruebas.v('pa') and material_id = pruebas.v('thhn')));
-- Nulo vuelve al del catálogo.
select public.fijar_minimo_proyecto(pruebas.v('pa'), pruebas.v('thhn'), null);
select pruebas.ok('nulo vuelve al mínimo del catálogo',
  (select not minimo_propio and stock_minimo = minimo_catalogo from public.v_existencias
   where proyecto_id = pruebas.v('pa') and material_id = pruebas.v('thhn')));
select pruebas.falla('rechaza un mínimo negativo',
  format('select public.fijar_minimo_proyecto(%L, %L, -1)', pruebas.v('pa'), pruebas.v('thhn')), 'de 0 en adelante');
reset role;

select pruebas.ok('queda en la bitácora',
  (select count(*) from public.bitacora where tabla = 'minimos_proyecto' and proyecto_id = pruebas.v('pa')) >= 3);

select pruebas.usuario('lectura');
set role authenticated;
select pruebas.falla('solo lectura no cambia el mínimo',
  format('select public.fijar_minimo_proyecto(%L, %L, 5)', pruebas.v('pa'), pruebas.v('thhn')), 'cambian el mínimo');
reset role;

select pruebas.usuario('externo');
set role authenticated;
select pruebas.falla('alguien de fuera no cambia el mínimo',
  format('select public.fijar_minimo_proyecto(%L, %L, 5)', pruebas.v('pa'), pruebas.v('thhn')), 'acceso a este proyecto');
select pruebas.ok('alguien de fuera no ve los mínimos', (select count(*) from public.minimos_proyecto) = 0);
reset role;

select pruebas.ok('nadie escribe la tabla directamente',
  not has_table_privilege('authenticated', 'public.minimos_proyecto', 'insert')
  and not has_table_privilege('authenticated', 'public.minimos_proyecto', 'update'));

select count(*) filter (where ok) as aprobadas, count(*) filter (where not ok) as fallidas from pruebas.resultados;
select nombre, detalle from pruebas.resultados where not ok order by n;
do $$
declare
  v_fallas text;
begin
  select string_agg(nombre || ': ' || coalesce(detalle, 'resultado inesperado'), E'\n' order by n)
  into v_fallas from pruebas.resultados where not ok;
  if v_fallas is not null then raise exception E'Fallaron pruebas de mínimos:\n%', v_fallas; end if;
end;
$$;
rollback;
