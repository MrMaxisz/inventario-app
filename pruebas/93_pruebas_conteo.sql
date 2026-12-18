-- Conteo físico guiado. Usa los proyectos, usuarios y materiales ficticios de
-- 10_pruebas_flujos.sql y cuenta en DEMO-C (pc), donde el bodeguero no tiene «ajustes».
\set ON_ERROR_STOP on
begin;

-- El gerente tiene «ajustes» en DEMO-C para aplicar el conteo.
insert into public.proyecto_miembros (proyecto_id, usuario_id, rol, ver_costos, ajustes)
values (pruebas.v('pc'), pruebas.v('gerente'), 'gerente', true, true)
on conflict (proyecto_id, usuario_id) do update set rol = 'gerente', ajustes = true;

-- Existencia: 200 m de cable a $0.50 y 10 breakers a $8.00 en DEMO-C.
select pruebas.usuario('residente');
set role authenticated;
select public.registrar_carga_inicial(pruebas.v('pc'), jsonb_build_array(
  jsonb_build_object('material_id', pruebas.v('thhn'), 'cantidad', 200, 'unidad', 'm', 'costo_unitario', 0.5),
  jsonb_build_object('material_id', pruebas.v('brk'), 'cantidad', 10, 'unidad', 'u', 'costo_unitario', 8)));
reset role;

-- Material que nunca se movió en la obra: aparece al contar.
insert into public.materiales (codigo, descripcion, categoria, unidad_base)
values ('CNT-PRB-1', 'Conector de prueba (ficticio)', 'Cajas', 'u');
select pruebas.guardar('nuevo', (select id from public.materiales where codigo = 'CNT-PRB-1'));

create function pg_temp.saldo(m uuid) returns numeric language sql as $$
  select coalesce((select cantidad from public.saldos where proyecto_id = pruebas.v('pc') and material_id = m), 0)
$$;
create function pg_temp.linea(c uuid, m uuid) returns uuid language sql as $$
  select id from public.conteo_lineas where conteo_id = c and material_id = m
$$;
create temp table antes as
  select pg_temp.saldo(pruebas.v('thhn')) as thhn, pg_temp.saldo(pruebas.v('brk')) as brk;
grant select on antes to authenticated;

-- ------------------------------------------------------------------ iniciar
select pruebas.usuario('lectura');
set role authenticated;
select pruebas.falla('lectura no inicia conteos (no es de la obra)',
  format('select public.iniciar_conteo(%L)', pruebas.v('pc')), 'proyecto');
reset role;

select pruebas.usuario('compras');
set role authenticated;
select pruebas.falla('compras no inicia conteos',
  format('select public.iniciar_conteo(%L)', pruebas.v('pc')), 'bodeguero o el residente');
select pruebas.falla('compras no ve las categorías para contar',
  format('select * from public.categorias_para_conteo(%L)', pruebas.v('pc')), 'bodeguero o el residente');
reset role;

select pruebas.usuario('bodeguero');
set role authenticated;
select pruebas.ok('el bodeguero ve las categorías de su bodega',
  exists (select 1 from public.categorias_para_conteo(pruebas.v('pc')) where categoria = 'Cables' and materiales >= 1));
select pruebas.guardar('c1', public.iniciar_conteo(pruebas.v('pc'), null, 'Conteo de fin de mes (ficticio)'));
select pruebas.falla('solo un conteo en curso por obra',
  format('select public.iniciar_conteo(%L)', pruebas.v('pc')), 'Ya hay un conteo en curso');
select pruebas.ok('la lista trae los materiales de la bodega con su saldo al iniciar',
  (select esperado_inicio from public.conteo_lineas where id = pg_temp.linea(pruebas.v('c1'), pruebas.v('thhn')))
    = (select thhn from antes)
  and (select esperado_inicio from public.conteo_lineas where id = pg_temp.linea(pruebas.v('c1'), pruebas.v('brk')))
    = (select brk from antes));
select pruebas.ok('nada viene contado al iniciar',
  not exists (select 1 from public.conteo_lineas where conteo_id = pruebas.v('c1') and contado is not null));
reset role;

-- ------------------------------------------------------------------ contar
select pruebas.usuario('compras');
set role authenticated;
select pruebas.falla('compras no cuenta',
  format('select public.contar_material(%L, 1)', pg_temp.linea(pruebas.v('c1'), pruebas.v('brk'))),
  'bodeguero o el residente');
reset role;

select pruebas.usuario('externo');
set role authenticated;
select pruebas.ok('quien no es de la obra no ve el conteo',
  not exists (select 1 from public.conteos where id = pruebas.v('c1'))
  and not exists (select 1 from public.conteo_lineas where conteo_id = pruebas.v('c1')));
reset role;

select pruebas.usuario('bodeguero');
set role authenticated;
select pruebas.falla('no se cuenta una cantidad negativa',
  format('select public.contar_material(%L, -1)', pg_temp.linea(pruebas.v('c1'), pruebas.v('brk'))), 'negativa');
-- Cable: faltan 3 m. Se cuenta en rollos de 100 m.
select public.contar_material(pg_temp.linea(pruebas.v('c1'), pruebas.v('thhn')),
  ((select thhn from antes) - 3) / 100, 'rollo', 'Rollo abierto en el nivel 2');
select pruebas.ok('lo contado en rollos se guarda en metros, con el saldo de ese momento',
  (select contado = (select thhn from antes) - 3 and esperado_al_contar = (select thhn from antes)
          and diferencia = -3 and contado_por = pruebas.v('bodeguero') and nota = 'Rollo abierto en el nivel 2'
   from public.conteo_lineas where id = pg_temp.linea(pruebas.v('c1'), pruebas.v('thhn'))));
-- Breakers: aparecen 2 de más.
select public.contar_material(pg_temp.linea(pruebas.v('c1'), pruebas.v('brk')), (select brk from antes) + 2);
-- Conector: no estaba en la lista; se encuentra en la bodega.
select pruebas.guardar('lcaja', public.agregar_a_conteo(pruebas.v('c1'), pruebas.v('nuevo')));
select pruebas.ok('agregar dos veces el mismo material no lo repite',
  public.agregar_a_conteo(pruebas.v('c1'), pruebas.v('nuevo')) = pruebas.v('lcaja')
  and (select agregado from public.conteo_lineas where id = pruebas.v('lcaja')));
select public.contar_material(pruebas.v('lcaja'), 5);
-- Un conteo se puede borrar para dejar el material sin contar.
select public.contar_material(pruebas.v('lcaja'), null);
select pruebas.ok('borrar lo contado deja el material sin contar',
  (select contado is null and esperado_al_contar is null and contado_en is null
   from public.conteo_lineas where id = pruebas.v('lcaja')));
select public.contar_material(pruebas.v('lcaja'), 5);
-- Mientras se cuenta sale material del cable ya contado.
select public.registrar_salida(pruebas.v('pc'),
  jsonb_build_array(jsonb_build_object('material_id', pruebas.v('thhn'), 'cantidad', 20, 'unidad', 'm')),
  'Nivel 1 (ficticio)', null, 'Electricista (ficticio)');
select pruebas.ok('una salida después de contar no cambia la diferencia',
  (select diferencia from public.conteo_lineas where id = pg_temp.linea(pruebas.v('c1'), pruebas.v('thhn'))) = -3);
reset role;

-- ------------------------------------------------------------------ aplicar
select pruebas.usuario('bodeguero');
set role authenticated;
select pruebas.falla('aplicar exige el permiso de ajustes',
  format('select public.aplicar_conteo(%L, %L)', pruebas.v('c1'), 'Prueba'), 'permiso de hacer ajustes');
reset role;

select pruebas.usuario('gerente');
set role authenticated;
select pruebas.falla('aplicar exige motivo',
  format('select public.aplicar_conteo(%L, %L)', pruebas.v('c1'), '  '), 'motivo');
select pruebas.guardar('m1', public.aplicar_conteo(pruebas.v('c1'), 'Conteo mensual (ficticio)'));
select pruebas.ok('el ajuste lleva el número del conteo y su motivo',
  (select m.tipo = 'ajuste' and m.motivo = 'Conteo físico CF-' || lpad(c.numero::text, 4, '0') || ': Conteo mensual (ficticio)'
   from public.movimientos m, public.conteos c where m.id = pruebas.v('m1') and c.id = pruebas.v('c1')));
select pruebas.ok('el ajuste tiene solo las diferencias, con su signo',
  (select count(*) from public.movimiento_lineas where movimiento_id = pruebas.v('m1')) = 3
  and (select delta_base from public.movimiento_lineas where movimiento_id = pruebas.v('m1') and material_id = pruebas.v('thhn')) = -3
  and (select delta_base from public.movimiento_lineas where movimiento_id = pruebas.v('m1') and material_id = pruebas.v('brk')) = 2
  and (select cantidad from public.movimiento_lineas where movimiento_id = pruebas.v('m1') and material_id = pruebas.v('thhn')) = 3);
select pruebas.ok('el saldo queda en lo contado menos lo que salió después',
  pg_temp.saldo(pruebas.v('thhn')) = (select thhn from antes) - 3 - 20
  and pg_temp.saldo(pruebas.v('brk')) = (select brk from antes) + 2
  and pg_temp.saldo(pruebas.v('nuevo')) = 5);
select pruebas.ok('los breakers que aparecieron entran al costo promedio',
  (select c.costo_unitario_base from public.movimiento_lineas ml join public.movimiento_lineas_costo c on c.linea_id = ml.id
   where ml.movimiento_id = pruebas.v('m1') and ml.material_id = pruebas.v('brk')) > 0);
select pruebas.ok('el conteo queda aplicado con quién y cuándo',
  (select estado = 'aplicado' and aplicado_por = pruebas.v('gerente') and aplicado_en is not null
          and movimiento_id = pruebas.v('m1') and motivo = 'Conteo mensual (ficticio)'
   from public.conteos where id = pruebas.v('c1')));
select pruebas.falla('no se aplica dos veces',
  format('select public.aplicar_conteo(%L, %L)', pruebas.v('c1'), 'Otra vez'), 'ya está aplicado');
select pruebas.falla('el ajuste de un conteo no se revierte',
  format('select public.revertir_movimiento(%L, %L)', pruebas.v('m1'), 'Prueba'), 'conteo físico');
reset role;

select pruebas.usuario('bodeguero');
set role authenticated;
select pruebas.falla('no se cuenta en un conteo aplicado',
  format('select public.contar_material(%L, 1)', pg_temp.linea(pruebas.v('c1'), pruebas.v('brk'))), 'ya está aplicado');
reset role;

-- ------------------------------------------------------------------ por categoría y cancelar
select pruebas.usuario('bodeguero');
set role authenticated;
select pruebas.guardar('c2', public.iniciar_conteo(pruebas.v('pc'), array['Protecciones']));
select pruebas.ok('un conteo por categoría solo trae esa categoría',
  exists (select 1 from public.conteo_lineas where conteo_id = pruebas.v('c2') and material_id = pruebas.v('brk'))
  and not exists (select 1 from public.conteo_lineas cl join public.materiales m on m.id = cl.material_id
                  where cl.conteo_id = pruebas.v('c2') and m.categoria <> 'Protecciones'));
select pruebas.ok('el conteo por categoría guarda cuáles',
  (select categorias = array['Protecciones'] from public.conteos where id = pruebas.v('c2')));
reset role;

select pruebas.usuario('gerente');
set role authenticated;
select pruebas.falla('no se aplica un conteo sin nada contado',
  format('select public.aplicar_conteo(%L, %L)', pruebas.v('c2'), 'Prueba'), 'ningún material contado');
reset role;

select pruebas.falla('una obra con un conteo en curso no se archiva',
  format('update public.proyectos set estado = %L where id = %L', 'archivado', pruebas.v('pc')), 'conteo físico en curso');

select pruebas.usuario('compras');
set role authenticated;
select pruebas.falla('compras no cancela conteos',
  format('select public.cancelar_conteo(%L, %L)', pruebas.v('c2'), 'Prueba'), 'cancela un conteo');
reset role;

select pruebas.usuario('bodeguero');
set role authenticated;
select pruebas.falla('cancelar exige motivo',
  format('select public.cancelar_conteo(%L, %L)', pruebas.v('c2'), ''), 'por qué');
select public.cancelar_conteo(pruebas.v('c2'), 'Se cuenta mañana (ficticio)');
select pruebas.ok('el conteo queda cancelado sin tocar el inventario',
  (select estado = 'cancelado' and cancelado_por = pruebas.v('bodeguero') and movimiento_id is null
   from public.conteos where id = pruebas.v('c2'))
  and pg_temp.saldo(pruebas.v('brk')) = (select brk from antes) + 2);
select pruebas.ok('después de cancelar se puede iniciar otro',
  public.iniciar_conteo(pruebas.v('pc')) is not null);
reset role;

-- ------------------------------------------------------------------ seguridad
select pruebas.ok('queda en la bitácora',
  (select count(*) from public.bitacora where tabla in ('conteos', 'conteo_lineas')) >= 5);
select pruebas.ok('nadie escribe conteos directamente',
  not has_table_privilege('authenticated', 'public.conteos', 'insert')
  and not has_table_privilege('authenticated', 'public.conteos', 'update')
  and not has_table_privilege('authenticated', 'public.conteo_lineas', 'update'));
select pruebas.ok('las ayudas internas no se pueden llamar desde la app',
  not has_function_privilege('authenticated', 'interno.conteo_en_curso(uuid)', 'execute')
  and not has_function_privilege('authenticated', 'interno.exigir_bodega(uuid)', 'execute'));

select count(*) filter (where ok) as aprobadas, count(*) filter (where not ok) as fallidas from pruebas.resultados;
select nombre, detalle from pruebas.resultados where not ok order by n;
do $$
declare
  v_fallas text;
begin
  select string_agg(nombre || ': ' || coalesce(detalle, 'resultado inesperado'), E'\n' order by n)
  into v_fallas from pruebas.resultados where not ok;
  if v_fallas is not null then raise exception E'Fallaron pruebas del conteo físico:\n%', v_fallas; end if;
end;
$$;
rollback;
