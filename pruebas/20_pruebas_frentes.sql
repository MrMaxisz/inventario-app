-- Usa los datos ficticios de 10_pruebas_flujos.sql y conserva los saldos
-- esperados por la prueba de concurrencia.
begin;

select pruebas.usuario('admin');
select set_config('request.jwt.claims', '{"aal":"aal2"}', false);
set role authenticated;
with nuevo as (
  insert into public.frentes (proyecto_id, nombre) values (pruebas.v('pb'), 'Nivel ajeno') returning id
)
select pruebas.guardar('frente_ajeno', id) from nuevo;
reset role;

select pruebas.usuario('residente');
set role authenticated;
with nuevos as (
  insert into public.frentes (proyecto_id, nombre, orden)
  values (pruebas.v('pa'), 'Nivel 1', 1), (pruebas.v('pa'), 'Nivel 2', 2) returning id, orden
)
select pruebas.guardar('frente_' || orden, id) from nuevos;
select pruebas.ok('residente crea un frente',
  (select tipo = 'nivel' and activo and creado_por = pruebas.v('residente')
   from public.frentes where id = pruebas.v('frente_1')));
select pruebas.falla('nombre único sin distinguir mayúsculas',
  format('insert into public.frentes (proyecto_id, nombre) values (%L, %L)', pruebas.v('pa'), 'nivel 1'),
  'frentes_nombre_unico');
with nueva as (
  insert into public.requisiciones (proyecto_id, titulo)
  values (pruebas.v('pa'), 'Cable para Nivel 1 (prueba)') returning id
)
select pruebas.guardar('req_frente', id) from nueva;
select pruebas.falla('línea rechaza frente de otro proyecto',
  format('insert into public.requisicion_lineas (requisicion_id, material_id, cantidad, unidad, frente_id)
          values (%L, %L, 1, %L, %L)', pruebas.v('req_frente'), pruebas.v('thhn'), 'rollo', pruebas.v('frente_ajeno')),
  'El frente no es de este proyecto');
insert into public.requisicion_lineas (requisicion_id, material_id, cantidad, unidad, frente_id)
values (pruebas.v('req_frente'), pruebas.v('thhn'), 1, 'rollo', pruebas.v('frente_1'));
select pruebas.ok('el borrador todavía no cuenta como pedido',
  (select material_id is null from public.estado_frentes(pruebas.v('pa')) where frente_id = pruebas.v('frente_1')));
select public.enviar_requisicion(pruebas.v('req_frente'));
select pruebas.falla('no se borra un frente usado en una requisición',
  format('delete from public.frentes where id = %L', pruebas.v('frente_1')), 'Desactívalo');
reset role;

select pruebas.usuario('compras');
set role authenticated;
select public.decidir_requisicion(pruebas.v('req_frente'), true);
reset role;

select pruebas.usuario('bodeguero');
set role authenticated;
select pruebas.ok('bodeguero puede leer frentes', (select count(*) from public.frentes) = 2);
select pruebas.falla('bodeguero no puede crear frentes',
  format('insert into public.frentes (proyecto_id, nombre) values (%L, %L)', pruebas.v('pa'), 'Nivel 3'),
  'row-level security');
update public.frentes set nombre = 'Cambio sin permiso' where id = pruebas.v('frente_1');
select pruebas.ok('bodeguero no puede editar frentes',
  (select nombre = 'Nivel 1' from public.frentes where id = pruebas.v('frente_1')));
select pruebas.falla('salida rechaza frente de otro proyecto',
  format('select public.registrar_salida(%L, %L::jsonb, %L, p_persona_nombre => %L, p_frente => %L)',
         pruebas.v('pa'), jsonb_build_array(jsonb_build_object('material_id', pruebas.v('thhn'), 'cantidad', 1, 'unidad', 'm')),
         'Prueba', 'Persona ficticia', pruebas.v('frente_ajeno')), 'El frente no es de este proyecto');
select public.registrar_carga_inicial(pruebas.v('pa'), jsonb_build_array(
  jsonb_build_object('material_id', pruebas.v('thhn'), 'cantidad', 1, 'unidad', 'rollo')));
select pruebas.guardar('salida_frente', public.registrar_salida(pruebas.v('pa'),
  jsonb_build_array(jsonb_build_object('material_id', pruebas.v('thhn'), 'cantidad', 40, 'unidad', 'm')),
  'Instalación ficticia', p_persona_nombre => 'Persona ficticia',
  p_ubicacion_obra => 'Cuarto técnico', p_frente => pruebas.v('frente_1')));
select pruebas.ok('estado sin costos: 100 m pedidos, 40 salidos y 60 pendientes',
  (select pedido_base = 100 and salido_base = 40 and pendiente_base = 60 and unidad_base = 'm'
   from public.estado_frentes(pruebas.v('pa')) where frente_id = pruebas.v('frente_1') and material_id = pruebas.v('thhn')));
select pruebas.ok('frente sin movimientos ni pedidos tiene material nulo',
  (select material_id is null and pedido_base = 0 and salido_base = 0
   from public.estado_frentes(pruebas.v('pa')) where frente_id = pruebas.v('frente_2')));
select pruebas.ok('el kardex muestra frente y detalle libre',
  (select frente = 'Nivel 1' and ubicacion_obra = 'Cuarto técnico'
   from public.v_kardex where movimiento_id = pruebas.v('salida_frente')));

select pruebas.guardar('salida_para_revertir', public.registrar_salida(pruebas.v('pa'),
  jsonb_build_array(jsonb_build_object('material_id', pruebas.v('thhn'), 'cantidad', 15, 'unidad', 'm')),
  'Prueba de reversión', p_persona_nombre => 'Persona ficticia', p_frente => pruebas.v('frente_1')));
select pruebas.guardar('reversion_frente', public.revertir_movimiento(pruebas.v('salida_para_revertir'), 'Prueba de frente'));
select pruebas.ok('la reversión conserva el frente original',
  (select frente_id = pruebas.v('frente_1') from public.movimientos where id = pruebas.v('reversion_frente')));
select public.registrar_devolucion(pruebas.v('pa'),
  jsonb_build_array(jsonb_build_object('material_id', pruebas.v('thhn'), 'cantidad', 5, 'unidad', 'm')),
  'Sobrante ficticio', p_persona_nombre => 'Persona ficticia', p_frente => pruebas.v('frente_1'));
select public.registrar_salida(pruebas.v('pa'),
  jsonb_build_array(jsonb_build_object('material_id', pruebas.v('thhn'), 'cantidad', 1, 'unidad', 'm')),
  'Salida ficticia sin pedido', p_persona_nombre => 'Persona ficticia', p_frente => pruebas.v('frente_2'));
reset role;

select pruebas.usuario('residente');
set role authenticated;
select pruebas.falla('no se borra un frente usado solo en movimientos',
  format('delete from public.frentes where id = %L', pruebas.v('frente_2')), 'Desactívalo');
update public.frentes set activo = false where id = pruebas.v('frente_1');
select pruebas.ok('frente inactivo conserva el histórico neto de reversiones y devoluciones',
  (select not activo and pedido_base = 100 and salido_base = 35 and pendiente_base = 65
   from public.estado_frentes(pruebas.v('pa')) where frente_id = pruebas.v('frente_1') and material_id = pruebas.v('thhn')));
select pruebas.ok('frente con salida y sin pedido tiene pendiente negativo',
  (select pedido_base = 0 and salido_base = 1 and pendiente_base = -1
   from public.estado_frentes(pruebas.v('pa')) where frente_id = pruebas.v('frente_2') and material_id = pruebas.v('thhn')));
reset role;

select pruebas.usuario('externo');
set role authenticated;
select pruebas.falla('usuario externo no consulta el estado del proyecto',
  format('select public.estado_frentes(%L)', pruebas.v('pa')), 'No tienes acceso');
reset role;

select count(*) filter (where ok) as aprobadas, count(*) filter (where not ok) as fallidas
from pruebas.resultados;
select n, nombre, detalle from pruebas.resultados where not ok order by n;
do $$
declare
  v_fallas text;
begin
  select string_agg(nombre || ': ' || coalesce(detalle, 'resultado inesperado'), E'\n' order by n)
  into v_fallas from pruebas.resultados where not ok;
  if v_fallas is not null then
    raise exception E'Fallaron pruebas de flujos:\n%', v_fallas;
  end if;
end;
$$;
rollback;
