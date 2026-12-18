-- Traslados entre obras con confirmación. Usa los proyectos, usuarios y materiales
-- ficticios de 10_pruebas_flujos.sql: DEMO-A (pa) envía a DEMO-C (pc).
\set ON_ERROR_STOP on
begin;

-- «externo» queda como bodeguero solo en la obra que recibe: no ve la obra que envía.
insert into public.proyecto_miembros (proyecto_id, usuario_id, rol, ver_costos)
values (pruebas.v('pc'), pruebas.v('externo'), 'bodeguero', true);

-- Existencia inicial: 100 u de tubo EMT a $2.00 en A y 10 u a $4.00 en C.
select pruebas.usuario('residente');
set role authenticated;
select public.registrar_carga_inicial(pruebas.v('pa'), jsonb_build_array(
  jsonb_build_object('material_id', pruebas.v('emt'), 'cantidad', 100, 'unidad', 'u', 'costo_unitario', 2)));
select public.registrar_carga_inicial(pruebas.v('pc'), jsonb_build_array(
  jsonb_build_object('material_id', pruebas.v('emt'), 'cantidad', 10, 'unidad', 'u', 'costo_unitario', 4)));
reset role;

create function pg_temp.saldo(p uuid) returns numeric language sql as $$
  select coalesce((select cantidad from public.saldos where proyecto_id = p and material_id = pruebas.v('emt')), 0)
$$;

-- ------------------------------------------------------------------ obras destino
select pruebas.usuario('bodeguero');
set role authenticated;
select pruebas.ok('el bodeguero ve las otras obras activas como destino',
  (select count(*) from public.obras_para_traslado(pruebas.v('pa')) o where o.id in (pruebas.v('pb'), pruebas.v('pc'))) = 2
  and not exists (select 1 from public.obras_para_traslado(pruebas.v('pa')) o where o.id = pruebas.v('pa')));
reset role;

select pruebas.usuario('lectura');
set role authenticated;
select pruebas.falla('lectura no ve la lista de destinos',
  format('select * from public.obras_para_traslado(%L)', pruebas.v('pa')), 'bodeguero o el residente');
select pruebas.falla('lectura no envía traslados',
  format('select public.enviar_traslado(%L, %L, %L, %L)', pruebas.v('pa'), pruebas.v('pc'),
    jsonb_build_array(jsonb_build_object('material_id', pruebas.v('emt'), 'cantidad', 1, 'unidad', 'u')), 'Prueba'),
  'bodeguero o el residente');
reset role;

-- ------------------------------------------------------------------ enviar
select pruebas.usuario('bodeguero');
set role authenticated;
select pruebas.falla('no se traslada a la misma obra',
  format('select public.enviar_traslado(%L, %L, %L, %L)', pruebas.v('pa'), pruebas.v('pa'),
    jsonb_build_array(jsonb_build_object('material_id', pruebas.v('emt'), 'cantidad', 1, 'unidad', 'u')), 'Prueba'),
  'misma');
select pruebas.falla('el motivo es obligatorio',
  format('select public.enviar_traslado(%L, %L, %L, %L)', pruebas.v('pa'), pruebas.v('pc'),
    jsonb_build_array(jsonb_build_object('material_id', pruebas.v('emt'), 'cantidad', 1, 'unidad', 'u')), '  '),
  'motivo');
select pruebas.falla('no se envía más de lo que hay',
  format('select public.enviar_traslado(%L, %L, %L, %L)', pruebas.v('pa'), pruebas.v('pc'),
    jsonb_build_array(jsonb_build_object('material_id', pruebas.v('emt'), 'cantidad', 101, 'unidad', 'u')), 'Prueba'),
  'Stock insuficiente');
select pruebas.guardar('t1', public.enviar_traslado(pruebas.v('pa'), pruebas.v('pc'),
  jsonb_build_array(jsonb_build_object('material_id', pruebas.v('emt'), 'cantidad', 50, 'unidad', 'u')),
  'Sobrante del nivel 3 (ficticio)'));
reset role;

select pruebas.ok('al enviar, sale de la obra que envía', pg_temp.saldo(pruebas.v('pa')) = 50);
select pruebas.ok('mientras está en camino, la obra que recibe no cambia', pg_temp.saldo(pruebas.v('pc')) = 10);
select pruebas.ok('el traslado queda en camino con su línea',
  (select estado from public.traslados where id = pruebas.v('t1')) = 'en_camino'
  and (select count(*) from public.traslado_lineas where traslado_id = pruebas.v('t1') and cantidad_base = 50) = 1);
select pruebas.ok('el envío es un movimiento de traslado que dice a qué obra va',
  (select m.tipo = 'traslado' and m.destino like 'DEMO-C%' from public.movimientos m
   join public.traslados t on t.movimiento_salida_id = m.id where t.id = pruebas.v('t1')));
select pruebas.ok('el envío sale al costo promedio de la obra ($2.00)',
  (select c.costo_unitario_base from public.movimiento_lineas_costo c
   join public.traslado_lineas tl on tl.linea_salida_id = c.linea_id where tl.traslado_id = pruebas.v('t1')) = 2);

-- ------------------------------------------------------------------ quién lo ve
select pruebas.usuario('externo');
set role authenticated;
select pruebas.ok('la obra que recibe ve el traslado y de dónde viene',
  (select origen_nombre like 'DEMO-A%' from public.traslados where id = pruebas.v('t1'))
  and (select count(*) from public.traslado_lineas where traslado_id = pruebas.v('t1')) = 1);
select pruebas.ok('pero no ve el inventario de la obra que envía',
  not exists (select 1 from public.saldos where proyecto_id = pruebas.v('pa')));
select pruebas.falla('la obra que recibe no cancela',
  format('select public.cancelar_traslado(%L, %L)', pruebas.v('t1'), 'No lo queremos'),
  'acceso a este proyecto');
reset role;

select pruebas.usuario('lectura');
set role authenticated;
select pruebas.ok('lectura en la obra que envía también lo ve',
  exists (select 1 from public.traslados where id = pruebas.v('t1')));
reset role;

-- ------------------------------------------------------------------ protecciones
select pruebas.usuario('residente');
set role authenticated;
select pruebas.falla('el envío no se revierte suelto',
  format('select public.revertir_movimiento(%L, %L)',
    (select movimiento_salida_id from public.traslados where id = pruebas.v('t1')), 'Prueba'),
  'cancélalo desde Traslados');
reset role;

select pruebas.falla('una obra con traslados en camino no se archiva',
  format('update public.proyectos set estado = %L where id = %L', 'archivado', pruebas.v('pc')),
  'en camino');

select pruebas.usuario('compras');
set role authenticated;
select pruebas.falla('Compras no confirma la llegada',
  format('select public.recibir_traslado(%L)', pruebas.v('t1')), 'obra que recibe');
reset role;

-- ------------------------------------------------------------------ recibir
select pruebas.guardar('t1_l', (select id from public.traslado_lineas where traslado_id = pruebas.v('t1')));
select pruebas.usuario('externo');
set role authenticated;
select pruebas.falla('no se recibe más de lo enviado',
  format('select public.recibir_traslado(%L, %L)', pruebas.v('t1'),
    jsonb_build_array(jsonb_build_object('linea_id', pruebas.v('t1_l'), 'cantidad', 51))),
  'más de lo enviado');
select pruebas.falla('si llegó menos, hay que explicar la diferencia',
  format('select public.recibir_traslado(%L, %L)', pruebas.v('t1'),
    jsonb_build_array(jsonb_build_object('linea_id', pruebas.v('t1_l'), 'cantidad', 40))),
  'explica la diferencia');
select pruebas.falla('no se recibe cero de todo',
  format('select public.recibir_traslado(%L, %L, %L)', pruebas.v('t1'),
    jsonb_build_array(jsonb_build_object('linea_id', pruebas.v('t1_l'), 'cantidad', 0)), 'No llegó'),
  'cero de todo');
select pruebas.falla('no se aceptan líneas de otro traslado',
  format('select public.recibir_traslado(%L, %L)', pruebas.v('t1'),
    jsonb_build_array(jsonb_build_object('linea_id', gen_random_uuid(), 'cantidad', 1))),
  'no es de este traslado');
select pruebas.ok('un intento fallido no deja nada a medias',
  (select cantidad_recibida from public.traslado_lineas where id = pruebas.v('t1_l')) is null);
select pruebas.guardar('t1_mov', public.recibir_traslado(pruebas.v('t1'),
  jsonb_build_array(jsonb_build_object('linea_id', pruebas.v('t1_l'), 'cantidad', 40)),
  'Llegaron 10 tubos doblados; se quedaron en la obra A (ficticio)'));
reset role;

select pruebas.ok('lo recibido entra a la obra que recibe', pg_temp.saldo(pruebas.v('pc')) = 50);
select pruebas.ok('la obra que envió no cambia al recibir', pg_temp.saldo(pruebas.v('pa')) = 50);
select pruebas.ok('entra con el costo con que salió y promedia (10 a $4 + 40 a $2 = $2.40)',
  (select costo_promedio from public.saldos_costo where proyecto_id = pruebas.v('pc') and material_id = pruebas.v('emt')) = 2.4
  and (select c.costo_unitario_base from public.movimiento_lineas_costo c
       join public.movimiento_lineas ml on ml.id = c.linea_id where ml.movimiento_id = pruebas.v('t1_mov')) = 2);
select pruebas.ok('el traslado queda recibido con la cantidad y la nota',
  (select estado = 'recibido' and recibido_por = pruebas.v('externo') and notas_recepcion like 'Llegaron 10%'
   from public.traslados where id = pruebas.v('t1'))
  and (select cantidad_recibida = 40 and cantidad_recibida_base = 40 from public.traslado_lineas where id = pruebas.v('t1_l')));
select pruebas.ok('la llegada es un traslado positivo en la obra que recibe',
  (select m.tipo = 'traslado' and m.proyecto_id = pruebas.v('pc') and m.destino like 'Llega de DEMO-A%'
   from public.movimientos m where m.id = pruebas.v('t1_mov'))
  and (select sum(delta_base) from public.movimiento_lineas where movimiento_id = pruebas.v('t1_mov')) = 40);
select pruebas.ok('en costos, sale $100 de A y entran $80 a C',
  (select sum(c.valor) from public.movimiento_lineas_costo c join public.movimiento_lineas ml on ml.id = c.linea_id
   join public.traslados t on t.movimiento_salida_id = ml.movimiento_id where t.id = pruebas.v('t1')) = -100
  and (select sum(c.valor) from public.movimiento_lineas_costo c join public.movimiento_lineas ml on ml.id = c.linea_id
       where ml.movimiento_id = pruebas.v('t1_mov')) = 80);

select pruebas.usuario('externo');
set role authenticated;
select pruebas.falla('no se recibe dos veces',
  format('select public.recibir_traslado(%L)', pruebas.v('t1')), 'ya se recibió');
reset role;
select pruebas.usuario('bodeguero');
set role authenticated;
select pruebas.falla('lo recibido ya no se cancela',
  format('select public.cancelar_traslado(%L, %L)', pruebas.v('t1'), 'Tarde'), 'ya se recibió');
reset role;
select pruebas.usuario('admin');
set role authenticated;
select pruebas.falla('la llegada no se revierte, ni siquiera el admin',
  format('select public.revertir_movimiento(%L, %L)', pruebas.v('t1_mov'), 'Prueba'), 'registra un ajuste');
reset role;

-- ------------------------------------------------------------------ cancelar
select pruebas.usuario('bodeguero');
set role authenticated;
select pruebas.guardar('t2', public.enviar_traslado(pruebas.v('pa'), pruebas.v('pc'),
  jsonb_build_array(jsonb_build_object('material_id', pruebas.v('emt'), 'cantidad', 10, 'unidad', 'u')),
  'Segundo envío (ficticio)', 'Con nota'));
select pruebas.falla('para cancelar hay que dar el motivo',
  format('select public.cancelar_traslado(%L, %L)', pruebas.v('t2'), ''), 'por qué se cancela');
select pruebas.guardar('t2_mov', public.cancelar_traslado(pruebas.v('t2'), 'Se equivocó de obra (ficticio)'));
reset role;

select pruebas.ok('al cancelar, el material vuelve a la obra que envió', pg_temp.saldo(pruebas.v('pa')) = 50);
select pruebas.ok('el traslado cancelado guarda quién, cuándo y por qué',
  (select estado = 'cancelado' and cancelado_por = pruebas.v('bodeguero') and motivo_cancelacion like 'Se equivocó%'
     and movimiento_cancelacion_id = pruebas.v('t2_mov')
   from public.traslados where id = pruebas.v('t2')));
select pruebas.ok('la cancelación es la reversión del envío',
  (select m.tipo = 'reversion' and m.movimiento_revertido_id = t.movimiento_salida_id
   from public.movimientos m join public.traslados t on t.id = pruebas.v('t2') where m.id = pruebas.v('t2_mov')));

select pruebas.usuario('bodeguero');
set role authenticated;
select pruebas.falla('no se cancela dos veces',
  format('select public.cancelar_traslado(%L, %L)', pruebas.v('t2'), 'Otra vez'), 'ya fue cancelado');
select pruebas.falla('lo cancelado no se recibe',
  format('select public.recibir_traslado(%L)', pruebas.v('t2')), 'fue cancelado');
reset role;

-- ------------------------------------------------------------------ destino archivado
update public.proyectos set estado = 'archivado' where id = pruebas.v('pb');
select pruebas.usuario('bodeguero');
set role authenticated;
select pruebas.falla('no se envía a una obra archivada',
  format('select public.enviar_traslado(%L, %L, %L, %L)', pruebas.v('pa'), pruebas.v('pb'),
    jsonb_build_array(jsonb_build_object('material_id', pruebas.v('emt'), 'cantidad', 1, 'unidad', 'u')), 'Prueba'),
  'archivada');
reset role;

-- ------------------------------------------------------------------ seguridad
select pruebas.ok('queda en la bitácora',
  (select count(*) from public.bitacora where tabla = 'traslados' and registro_id in (pruebas.v('t1')::text, pruebas.v('t2')::text)) >= 4);
select pruebas.ok('nadie escribe traslados directamente',
  not has_table_privilege('authenticated', 'public.traslados', 'insert')
  and not has_table_privilege('authenticated', 'public.traslados', 'update')
  and not has_table_privilege('authenticated', 'public.traslado_lineas', 'update'));
select pruebas.ok('la reversión interna no se puede llamar desde la app',
  not has_function_privilege('authenticated', 'interno.revertir(uuid, text)', 'execute'));

select count(*) filter (where ok) as aprobadas, count(*) filter (where not ok) as fallidas from pruebas.resultados;
select nombre, detalle from pruebas.resultados where not ok order by n;
do $$
declare
  v_fallas text;
begin
  select string_agg(nombre || ': ' || coalesce(detalle, 'resultado inesperado'), E'\n' order by n)
  into v_fallas from pruebas.resultados where not ok;
  if v_fallas is not null then raise exception E'Fallaron pruebas de traslados:\n%', v_fallas; end if;
end;
$$;
rollback;
