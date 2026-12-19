-- Editar los datos del proyecto y su ubicación en el mapa.
-- Usa los proyectos y usuarios ficticios de 10_pruebas_flujos.sql.
\set ON_ERROR_STOP on
begin;

select pruebas.usuario('admin');
set role authenticated;
update public.proyectos set nombre = 'Obra ficticia renombrada', cliente = 'La empresa (ficticio)',
  ubicacion = 'San Salvador (ficticio)', latitud = 13.692900, longitud = -89.218200, fecha_fin = date '2027-06-30'
where id = pruebas.v('pa');
select pruebas.ok('el admin edita nombre, cliente, dirección, fechas y coordenadas',
  (select nombre = 'Obra ficticia renombrada' and latitud = 13.6929 and longitud = -89.2182 and fecha_fin = date '2027-06-30'
   from public.proyectos where id = pruebas.v('pa')));
select pruebas.falla('no se guarda solo la latitud',
  format('update public.proyectos set latitud = 10, longitud = null where id = %L', pruebas.v('pa')), 'proyectos_coordenadas');
select pruebas.falla('no se guardan coordenadas fuera de rango',
  format('update public.proyectos set latitud = 95, longitud = 10 where id = %L', pruebas.v('pa')), 'proyectos_coordenadas');
update public.proyectos set latitud = null, longitud = null where id = pruebas.v('pa');
select pruebas.ok('se puede quitar la ubicación', (select latitud is null and longitud is null from public.proyectos where id = pruebas.v('pa')));
reset role;

select pruebas.usuario('gerente');
set role authenticated;
update public.proyectos set nombre = 'Cambio no permitido' where id = pruebas.v('pa');
select pruebas.ok('quien no es admin no cambia los datos (la regla lo ignora)',
  (select nombre from public.proyectos where id = pruebas.v('pa')) = 'Obra ficticia renombrada');
select pruebas.ok('el equipo ve las coordenadas de su obra',
  exists (select latitud, longitud from public.proyectos where id = pruebas.v('pa')));
reset role;

select count(*) filter (where ok) as aprobadas, count(*) filter (where not ok) as fallidas from pruebas.resultados;
select nombre, detalle from pruebas.resultados where not ok order by n;
do $$
declare
  v_fallas text;
begin
  select string_agg(nombre || ': ' || coalesce(detalle, 'resultado inesperado'), E'\n' order by n)
  into v_fallas from pruebas.resultados where not ok;
  if v_fallas is not null then raise exception E'Fallaron pruebas de los datos del proyecto:\n%', v_fallas; end if;
end;
$$;
rollback;
