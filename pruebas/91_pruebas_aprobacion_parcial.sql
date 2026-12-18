-- Aprobación parcial de requisiciones. Usa los proyectos, usuarios y materiales
-- ficticios de 10_pruebas_flujos.sql.
\set ON_ERROR_STOP on
begin;

-- El residente pide tres materiales.
select pruebas.usuario('residente');
set role authenticated;
insert into public.requisiciones (proyecto_id, titulo) values (pruebas.v('pa'), 'Parcial (ficticio)');
select pruebas.guardar('rp', (select id from public.requisiciones where titulo = 'Parcial (ficticio)'));
insert into public.requisicion_lineas (requisicion_id, material_id, cantidad, unidad) values
  (pruebas.v('rp'), pruebas.v('thhn'), 3, 'rollo'),
  (pruebas.v('rp'), pruebas.v('brk'), 20, 'u'),
  (pruebas.v('rp'), pruebas.v('caja'), 50, 'u');
select pruebas.guardar('rp_thhn', (select id from public.requisicion_lineas where requisicion_id = pruebas.v('rp') and material_id = pruebas.v('thhn')));
select pruebas.guardar('rp_brk', (select id from public.requisicion_lineas where requisicion_id = pruebas.v('rp') and material_id = pruebas.v('brk')));
select pruebas.guardar('rp_caja', (select id from public.requisicion_lineas where requisicion_id = pruebas.v('rp') and material_id = pruebas.v('caja')));
select public.enviar_requisicion(pruebas.v('rp'));
reset role;

-- Nadie más puede usar la excepción del trigger, aunque marque la transacción.
select pruebas.usuario('residente');
set role authenticated;
select set_config('inventario.ajuste_aprobacion', 'on', true);
update public.requisicion_lineas set cantidad = 1 where id = pruebas.v('rp_thhn');
select set_config('inventario.ajuste_aprobacion', 'off', true);
reset role;
select pruebas.usuario('compras');
set role authenticated;
select set_config('inventario.ajuste_aprobacion', 'on', true);
update public.requisicion_lineas set cantidad = 1 where id = pruebas.v('rp_thhn');
delete from public.requisicion_lineas where id = pruebas.v('rp_caja');
select set_config('inventario.ajuste_aprobacion', 'off', true);
reset role;
select pruebas.ok('marcar la transacción no deja cambiar líneas enviadas fuera de la aprobación',
  (select cantidad from public.requisicion_lineas where id = pruebas.v('rp_thhn')) = 3
  and exists (select 1 from public.requisicion_lineas where id = pruebas.v('rp_caja')));

select pruebas.usuario('compras');
set role authenticated;
select pruebas.falla('no aprueba más de lo pedido',
  format('select public.decidir_requisicion(%L, true, %L, %L::jsonb)', pruebas.v('rp'), 'x',
    jsonb_build_array(jsonb_build_object('linea_id', pruebas.v('rp_thhn'), 'cantidad', 4))::text), 'lo pedido o menos');
select pruebas.falla('pide un motivo para el cambio',
  format('select public.decidir_requisicion(%L, true, null, %L::jsonb)', pruebas.v('rp'),
    jsonb_build_array(jsonb_build_object('linea_id', pruebas.v('rp_thhn'), 'cantidad', 2))::text), 'Explica por qué');
select pruebas.falla('no quita todos los materiales',
  format('select public.decidir_requisicion(%L, true, %L, %L::jsonb)', pruebas.v('rp'), 'Hay existencia',
    jsonb_build_array(
      jsonb_build_object('linea_id', pruebas.v('rp_thhn'), 'cantidad', 0),
      jsonb_build_object('linea_id', pruebas.v('rp_brk'), 'cantidad', 0),
      jsonb_build_object('linea_id', pruebas.v('rp_caja'), 'cantidad', 0))::text), 'rechaza la requisición');
select pruebas.falla('no acepta líneas de otra requisición',
  format('select public.decidir_requisicion(%L, true, %L, %L::jsonb)', pruebas.v('rp'), 'x',
    jsonb_build_array(jsonb_build_object('linea_id', pruebas.v('reqlin'), 'cantidad', 1))::text), 'no es de esta requisición');
select pruebas.ok('un intento fallido no deja cambios',
  (select count(*) from public.requisicion_lineas where requisicion_id = pruebas.v('rp')) = 3
  and (select estado from public.requisiciones where id = pruebas.v('rp')) = 'enviada');

-- Aprueba 2 de 3 rollos, quita las cajas y deja los breakers igual.
select public.decidir_requisicion(pruebas.v('rp'), true, 'Hay existencia en bodega',
  jsonb_build_array(
    jsonb_build_object('linea_id', pruebas.v('rp_thhn'), 'cantidad', 2, 'motivo', 'Alcanza con 2 rollos'),
    jsonb_build_object('linea_id', pruebas.v('rp_caja'), 'cantidad', 0),
    jsonb_build_object('linea_id', pruebas.v('rp_brk'), 'cantidad', 20)));
reset role;

select pruebas.ok('queda aprobada', (select estado from public.requisiciones where id = pruebas.v('rp')) = 'aprobada');
select pruebas.ok('la línea bajada guarda lo pedido y su motivo',
  (select cantidad = 2 and cantidad_solicitada = 3 and cantidad_base = 200 and motivo_ajuste = 'Alcanza con 2 rollos'
   from public.requisicion_lineas where id = pruebas.v('rp_thhn')));
select pruebas.ok('la línea sin cambio queda igual',
  (select cantidad = 20 and cantidad_solicitada is null and motivo_ajuste is null
   from public.requisicion_lineas where id = pruebas.v('rp_brk')));
select pruebas.ok('la línea quitada sale de la requisición',
  not exists (select 1 from public.requisicion_lineas where id = pruebas.v('rp_caja')));
select pruebas.ok('la línea quitada queda registrada con el motivo general',
  (select cantidad = 50 and unidad = 'u' and motivo = 'Hay existencia en bodega' and quitada_por = pruebas.v('compras')
   from public.requisicion_lineas_quitadas where requisicion_id = pruebas.v('rp') and material_id = pruebas.v('caja')));
select pruebas.ok('queda en la bitácora',
  (select count(*) from public.bitacora
   where (tabla = 'requisicion_lineas' and registro_id in (pruebas.v('rp_thhn')::text, pruebas.v('rp_caja')::text))
      or (tabla = 'requisicion_lineas_quitadas' and proyecto_id = pruebas.v('pa'))) >= 3);

select pruebas.usuario('residente');
set role authenticated;
select pruebas.ok('el autor ve lo quitado',
  (select count(*) from public.requisicion_lineas_quitadas where requisicion_id = pruebas.v('rp')) = 1);
select pruebas.falla('después de aprobar no se cambia lo aprobado',
  format('update public.requisicion_lineas set motivo_ajuste = %L where id = %L', 'otro', pruebas.v('rp_thhn')), 'permission denied');
reset role;

-- La OC y la recepción trabajan con lo aprobado.
select pruebas.usuario('compras');
set role authenticated;
select public.marcar_requisicion_comprada(pruebas.v('rp'), 'OC-PARCIAL', pruebas.v('prov'),
  jsonb_build_array(
    jsonb_build_object('linea_id', pruebas.v('rp_thhn'), 'cantidad_comprada', 2),
    jsonb_build_object('linea_id', pruebas.v('rp_brk'), 'cantidad_comprada', 20)));
reset role;
select pruebas.ok('lo pendiente de recibir es lo aprobado (200 m)',
  (select cantidad_comprada_base from public.requisicion_lineas where id = pruebas.v('rp_thhn')) = 200);

select pruebas.usuario('externo');
set role authenticated;
select pruebas.ok('alguien de fuera no ve lo quitado', (select count(*) from public.requisicion_lineas_quitadas) = 0);
reset role;

select pruebas.ok('nadie escribe lo quitado directamente',
  not has_table_privilege('authenticated', 'public.requisicion_lineas_quitadas', 'insert')
  and not has_table_privilege('authenticated', 'public.requisicion_lineas_quitadas', 'delete'));

select count(*) filter (where ok) as aprobadas, count(*) filter (where not ok) as fallidas from pruebas.resultados;
select nombre, detalle from pruebas.resultados where not ok order by n;
do $$
declare
  v_fallas text;
begin
  select string_agg(nombre || ': ' || coalesce(detalle, 'resultado inesperado'), E'\n' order by n)
  into v_fallas from pruebas.resultados where not ok;
  if v_fallas is not null then raise exception E'Fallaron pruebas de aprobación parcial:\n%', v_fallas; end if;
end;
$$;
rollback;
