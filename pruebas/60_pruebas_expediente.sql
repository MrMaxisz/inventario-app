-- Expediente, imprevistos y proyección. Todos los datos de prueba son ficticios.
\set ON_ERROR_STOP on
begin;

update public.perfiles set activo = true where id = pruebas.v('tecnico');
with nuevo as (
  insert into auth.users (email, raw_user_meta_data)
  values ('transporte-expediente@demo.test', '{"nombre":"Transporte (ficticio)"}') returning id
)
select pruebas.guardar('transporte_08', id) from nuevo;
insert into public.proyecto_miembros (proyecto_id, usuario_id, rol)
values (pruebas.v('pa'), pruebas.v('transporte_08'), 'transporte');

select pruebas.usuario('residente');
set role authenticated;
insert into storage.objects (bucket_id, name, metadata)
values ('expediente', pruebas.v('pa') || '/2026/00000000-0000-4000-8000-000000000008.pdf',
        '{"size":100,"mimetype":"application/pdf"}');
select pruebas.guardar('documento_08', public.registrar_documento(pruebas.v('pa'), 'planilla', 'Planilla (ficticio)',
  'planilla.pdf', pruebas.v('pa') || '/2026/00000000-0000-4000-8000-000000000008.pdf',
  'application/pdf', 100, null, 'Semana 49', null));
select pruebas.ok('Residente sube y registra una planilla, visible en tabla y Storage',
  exists (select 1 from public.documentos_proyecto where id = pruebas.v('documento_08') and subido_por = pruebas.v('residente'))
  and exists (select 1 from storage.objects where bucket_id = 'expediente'));
select pruebas.ok('Reintentar el registro del mismo archivo devuelve el mismo documento',
  pruebas.v('documento_08') = public.registrar_documento(pruebas.v('pa'), 'planilla', 'Planilla (ficticio)',
    'planilla.pdf', pruebas.v('pa') || '/2026/00000000-0000-4000-8000-000000000008.pdf', 'application/pdf', 100));
select pruebas.falla('No se registra una ruta de otro proyecto',
  format('select public.registrar_documento(%L,%L,%L,%L,%L,%L,100)',
    pruebas.v('pa'), 'planilla', 'Otro (ficticio)', 'otro.pdf',
    pruebas.v('pb') || '/2026/00000000-0000-4000-8000-000000000008.pdf', 'application/pdf'), 'ruta');
select pruebas.falla('No se registra una ruta sin archivo',
  format('select public.registrar_documento(%L,%L,%L,%L,%L,%L,100)',
    pruebas.v('pa'), 'plano', 'Plano (ficticio)', 'plano.pdf',
    pruebas.v('pa') || '/2026/00000000-0000-4000-8000-000000000009.pdf', 'application/pdf'), 'archivo');
select pruebas.falla('No se acepta un tamaño distinto del guardado en Storage',
  format('select public.registrar_documento(%L,%L,%L,%L,%L,%L,101)',
    pruebas.v('pa'), 'planilla', 'Planilla (ficticio)', 'planilla.pdf',
    pruebas.v('pa') || '/2026/00000000-0000-4000-8000-000000000008.pdf', 'application/pdf'), 'tamaño');
reset role;

select pruebas.usuario('bodeguero');
set role authenticated;
select pruebas.falla('Bodega no sube documentos',
  format('insert into storage.objects (bucket_id, name) values (%L,%L)', 'expediente',
    pruebas.v('pa') || '/2026/00000000-0000-4000-8000-000000000009.pdf'), 'row-level security');
select pruebas.falla('Bodega no registra documentos por RPC',
  format('select public.registrar_documento(%L,%L,%L,%L,%L,%L,100)', pruebas.v('pa'), 'planilla',
    'Planilla (ficticio)', 'planilla.pdf', 'ruta', 'application/pdf'), 'permiso');
select pruebas.falla('Bodega no quita documentos ajenos',
  format('select public.eliminar_documento(%L,%L)', pruebas.v('documento_08'), 'Motivo (ficticio)'), 'permiso');
reset role;

select pruebas.usuario('tecnico');
set role authenticated;
select pruebas.falla('Técnico no sube documentos',
  format('insert into storage.objects (bucket_id, name) values (%L,%L)', 'expediente',
    pruebas.v('pa') || '/2026/00000000-0000-4000-8000-000000000009.pdf'), 'row-level security');
select pruebas.ok('Técnico consulta el expediente', exists (select 1 from public.documentos_proyecto));
reset role;

select pruebas.usuario('transporte_08');
set role authenticated;
select pruebas.ok('Transporte no ve documentos ni archivos',
  not exists (select 1 from public.documentos_proyecto)
  and not exists (select 1 from storage.objects where bucket_id = 'expediente'));
select pruebas.falla('Transporte no consulta frentes completos',
  format('select * from public.frentes_completos(%L)', pruebas.v('pa')), 'acceso');
reset role;

select pruebas.usuario('externo');
set role authenticated;
select pruebas.ok('Un miembro de otro proyecto no ve documentos ni archivos',
  not exists (select 1 from public.documentos_proyecto)
  and not exists (select 1 from storage.objects where bucket_id = 'expediente'));
reset role;

update public.proyectos set estado = 'archivado', archivado_en = now(), archivado_por = pruebas.v('admin')
where id = pruebas.v('pa');
select pruebas.usuario('residente');
set role authenticated;
select pruebas.ok('El expediente archivado permite ver y descargar',
  exists (select 1 from public.documentos_proyecto where id = pruebas.v('documento_08'))
  and exists (select 1 from storage.objects where bucket_id = 'expediente'));
select pruebas.falla('El expediente archivado no permite subir archivos',
  format('insert into storage.objects (bucket_id, name) values (%L,%L)', 'expediente',
    pruebas.v('pa') || '/2026/00000000-0000-4000-8000-000000000009.pdf'), 'row-level security');
select pruebas.falla('El expediente archivado no permite quitar documentos',
  format('select public.eliminar_documento(%L,%L)', pruebas.v('documento_08'), 'Motivo (ficticio)'), 'archivado');
reset role;
update public.proyectos set estado = 'activo', archivado_en = null, archivado_por = null where id = pruebas.v('pa');

select pruebas.usuario('residente');
set role authenticated;
select public.eliminar_documento(pruebas.v('documento_08'), 'Duplicado (ficticio)');
select pruebas.ok('Un documento quitado se oculta también en Storage',
  not exists (select 1 from public.documentos_proyecto where id = pruebas.v('documento_08'))
  and not exists (select 1 from storage.objects where bucket_id = 'expediente'));
reset role;
select pruebas.usuario('admin');
select set_config('request.jwt.claims', '{"aal":"aal2"}', false);
set role authenticated;
select pruebas.ok('Se audita quién quitó el documento y por qué',
  exists (select 1 from public.bitacora where tabla = 'documentos_proyecto' and accion = 'UPDATE'
    and registro_id = pruebas.v('documento_08')::text and despues ->> 'eliminado_en' is not null
    and despues ->> 'motivo_eliminacion' = 'Duplicado (ficticio)' and usuario_id = pruebas.v('residente')));
reset role;
select pruebas.ok('Quitar conserva el objeto físico', exists (select 1 from storage.objects where bucket_id = 'expediente'));

-- El material nuevo permite calcular el promedio sin depender de los precios de otras pruebas.
with nuevo as (
  insert into public.materiales (codigo, descripcion, categoria, unidad_base)
  values ('EXP-08', 'Conector de prueba (ficticio)', 'Pruebas', 'u') returning id
)
select pruebas.guardar('material_08', id) from nuevo;
select pruebas.usuario('admin');
select set_config('request.jwt.claims', '{"aal":"aal2"}', false);
set role authenticated;
select public.registrar_entrada(pruebas.v('pa'), pruebas.v('prov'), 'factura', 'EXP08-A1',
  pruebas.v('pa') || '/2026/prueba.jpg', jsonb_build_array(jsonb_build_object(
    'material_id', pruebas.v('material_08'), 'cantidad', 1, 'unidad', 'u', 'costo_unitario', 3), jsonb_build_object(
    'material_id', pruebas.v('material_08'), 'cantidad', 1, 'unidad', 'u', 'costo_unitario', 3)));
select public.registrar_entrada(pruebas.v('pa'), pruebas.v('prov'), 'factura', 'EXP08-A2',
  pruebas.v('pa') || '/2026/prueba.jpg', jsonb_build_array(jsonb_build_object(
    'material_id', pruebas.v('material_08'), 'cantidad', 6, 'unidad', 'u', 'costo_unitario', 7)));
select pruebas.guardar('revertir_08', public.registrar_entrada(pruebas.v('pa'), pruebas.v('prov'), 'factura', 'EXP08-REV',
  pruebas.v('pa') || '/2026/prueba.jpg', jsonb_build_array(jsonb_build_object(
    'material_id', pruebas.v('material_08'), 'cantidad', 1, 'unidad', 'u', 'costo_unitario', 100))));
select public.revertir_movimiento(pruebas.v('revertir_08'), 'Entrada duplicada (ficticio)');
select public.registrar_entrada(pruebas.v('pb'), pruebas.v('prov'), 'factura', 'EXP08-B',
  pruebas.v('pb') || '/2026/prueba.jpg', jsonb_build_array(jsonb_build_object(
    'material_id', pruebas.v('material_08'), 'cantidad', 1, 'unidad', 'u', 'costo_unitario', 9)));
reset role;
update public.proyectos set estado = 'archivado', archivado_en = now(), archivado_por = pruebas.v('admin')
where id = pruebas.v('pb');

select pruebas.usuario('gerente');
set role authenticated;
select pruebas.ok('El historial solo incluye proyectos con permiso de costos y excluye reversiones',
  (select count(*) = 3 and bool_and(proyecto_codigo = 'DEMO-A' and costo_unitario_base in (3, 7))
   from public.precios_pagados(pruebas.v('material_08'))));
select pruebas.ok('El resumen pondera por cantidad y cuenta una compra aunque tenga dos líneas',
  (select minimo = 3 and maximo = 7 and promedio_ponderado = (2 * 3 + 6 * 7) / 8.0 and cantidad_compras = 2
   from public.resumen_precios_pagados(pruebas.v('material_08'))));
reset role;
select pruebas.usuario('admin');
select set_config('request.jwt.claims', '{"aal":"aal2"}', false);
set role authenticated;
select pruebas.ok('Admin ve los precios de proyectos archivados',
  exists (select 1 from public.precios_pagados(pruebas.v('material_08'))
    where proyecto_codigo = 'DEMO-B' and proyecto_estado = 'archivado' and costo_unitario_base = 9));
reset role;

with nuevo as (
  insert into public.frentes (proyecto_id, nombre)
  values (pruebas.v('pa'), 'Nivel de prueba (ficticio)') returning id
)
select pruebas.guardar('frente_08', id) from nuevo;
update public.proyecto_miembros set ver_costos = false where proyecto_id = pruebas.v('pa') and usuario_id = pruebas.v('residente');
select pruebas.usuario('residente');
set role authenticated;
select pruebas.falla('Residente sin costos no registra imprevistos',
  format('select public.guardar_imprevisto(p_proyecto => %L,p_descripcion => %L,p_monto => 12)',
    pruebas.v('pa'), 'Falta una pieza (ficticio)'), 'ver costos');
reset role;
update public.proyecto_miembros set ver_costos = true where proyecto_id = pruebas.v('pa') and usuario_id = pruebas.v('residente');

select pruebas.usuario('residente');
set role authenticated;
select pruebas.guardar('abierto_08', public.guardar_imprevisto(
  p_proyecto => pruebas.v('pa'), p_descripcion => 'Falta una pieza (ficticio)', p_monto => 12, p_frente => pruebas.v('frente_08')));
select pruebas.guardar('resuelto_08', public.guardar_imprevisto(
  p_proyecto => pruebas.v('pa'), p_descripcion => 'Reparación (ficticio)', p_monto => 51, p_frente => pruebas.v('frente_08')));
select pruebas.guardar('descartado_08', public.guardar_imprevisto(
  p_proyecto => pruebas.v('pa'), p_descripcion => 'Posible reposición (ficticio)', p_monto => 25));
select pruebas.ok('El residente con costos puede registrar y editar el monto',
  pruebas.v('abierto_08') = public.guardar_imprevisto(pruebas.v('abierto_08'), pruebas.v('pa'),
    'Faltan dos piezas (ficticio)', 16, pruebas.v('frente_08')));
select pruebas.falla('Residente no cierra imprevistos',
  format('select public.cerrar_imprevisto(%L,%L,%L)', pruebas.v('abierto_08'), 'resuelto', 'Recibido (ficticio)'), 'Solo el gerente');
select pruebas.ok('Residente con costos puede proyectar aunque no vea presupuesto por frente',
  (select imprevistos_abiertos_usd = 92 from public.proyeccion_cierre(pruebas.v('pa'))));
reset role;

select pruebas.usuario('bodeguero');
set role authenticated;
select pruebas.ok('Bodega sin permiso de costos no ve imprevistos ni precios',
  not exists (select 1 from public.imprevistos) and not exists (select 1 from public.precios_pagados(pruebas.v('material_08'))));
select pruebas.falla('Bodega sin permiso de costos no consulta proyección',
  format('select * from public.proyeccion_cierre(%L)', pruebas.v('pa')), 'ver costos');
reset role;

select pruebas.usuario('gerente');
set role authenticated;
select pruebas.falla('Gerente debe escribir una nota de cierre',
  format('select public.cerrar_imprevisto(%L,%L,%L)', pruebas.v('resuelto_08'), 'resuelto', ' '), 'nota de cierre');
select public.cerrar_imprevisto(pruebas.v('resuelto_08'), 'resuelto', 'Registrado en compras (ficticio)');
select public.cerrar_imprevisto(pruebas.v('descartado_08'), 'descartado', 'Se reutilizó material (ficticio)');
select pruebas.ok('La proyección cuadra con las partidas y solamente suma imprevistos abiertos',
  (select p.asignado_usd = (select coalesce(sum(e.materiales_usd), 0) from public.estado_partidas(pruebas.v('pa')) e)
    and p.imprevistos_abiertos_usd = 16
    and p.proyectado_usd = p.ejecutado_usd + p.comprometido_usd + p.por_comprar_usd + p.imprevistos_abiertos_usd
    and p.saldo_proyectado_usd = p.asignado_usd - p.proyectado_usd
   from public.proyeccion_cierre(pruebas.v('pa')) p));
select pruebas.ok('El saldo por frente descuenta solamente los imprevistos abiertos de ese frente',
  (select imprevistos_abiertos_usd = 16
    and saldo_proyectado_usd = asignado_usd - ejecutado_usd - comprometido_usd - por_comprar_usd - 16
   from public.estado_presupuesto_frentes(pruebas.v('pa')) where frente_id = pruebas.v('frente_08')));
reset role;

-- Dos requisiciones del mismo frente. Una queda pendiente después de completar la primera.
select pruebas.usuario('residente');
set role authenticated;
with nuevas as (
  insert into public.requisiciones (proyecto_id, titulo)
  select pruebas.v('pa'), titulo from (values ('Pedido uno (ficticio)'), ('Pedido dos (ficticio)')) t(titulo)
  returning id, titulo
)
select pruebas.guardar(case when titulo like 'Pedido uno%' then 'req1_08' else 'req2_08' end, id) from nuevas;
with nuevas as (
  insert into public.requisicion_lineas (requisicion_id, material_id, cantidad, unidad, frente_id)
  values (pruebas.v('req1_08'), pruebas.v('material_08'), 2, 'u', pruebas.v('frente_08')),
         (pruebas.v('req1_08'), pruebas.v('brk'), 1, 'u', pruebas.v('frente_08')),
         (pruebas.v('req2_08'), pruebas.v('material_08'), 1, 'u', pruebas.v('frente_08'))
  returning id, requisicion_id, material_id
)
select pruebas.guardar(case when requisicion_id = pruebas.v('req2_08') then 'linea3_08'
  when material_id = pruebas.v('material_08') then 'linea1_08' else 'linea2_08' end, id) from nuevas;
select public.enviar_requisicion(pruebas.v('req1_08'));
reset role;

select pruebas.usuario('compras');
set role authenticated;
select public.decidir_requisicion(pruebas.v('req1_08'), true);
select public.marcar_requisicion_comprada(pruebas.v('req1_08'), 'OC-EXP-UNO', pruebas.v('prov'));
reset role;

select pruebas.usuario('bodeguero');
set role authenticated;
select public.registrar_entrada(pruebas.v('pa'), pruebas.v('prov'), 'factura', 'EXP08-F1',
  pruebas.v('pa') || '/2026/prueba.jpg', jsonb_build_array(jsonb_build_object(
    'material_id', pruebas.v('material_08'), 'cantidad', 2, 'unidad', 'u', 'requisicion_linea_id', pruebas.v('linea1_08'))),
  pruebas.v('req1_08'));
select pruebas.ok('El frente todavía no está completo después de la primera línea',
  not exists (select 1 from public.frentes_completos(pruebas.v('pa')) where frente_id = pruebas.v('frente_08')));
select pruebas.guardar('entrada_final_08', public.registrar_entrada(pruebas.v('pa'), pruebas.v('prov'), 'factura', 'EXP08-F2',
  pruebas.v('pa') || '/2026/prueba.jpg', jsonb_build_array(jsonb_build_object(
    'material_id', pruebas.v('brk'), 'cantidad', 1, 'unidad', 'u', 'requisicion_linea_id', pruebas.v('linea2_08'))),
  pruebas.v('req1_08')));
select pruebas.ok('El frente se completa al recibir la última línea',
  exists (select 1 from public.frentes_completos(pruebas.v('pa')) f
    join public.movimientos m on m.id = pruebas.v('entrada_final_08') and m.fecha = f.completo_desde
    where f.frente_id = pruebas.v('frente_08') and f.total_lineas = 2));
reset role;
select pruebas.usuario('residente');
set role authenticated;
select public.enviar_requisicion(pruebas.v('req2_08'));
reset role;
select pruebas.usuario('compras');
set role authenticated;
select public.decidir_requisicion(pruebas.v('req2_08'), true);
select pruebas.ok('Una línea aprobada pendiente retira el aviso',
  not exists (select 1 from public.frentes_completos(pruebas.v('pa')) where frente_id = pruebas.v('frente_08')));
select public.marcar_requisicion_comprada(pruebas.v('req2_08'), 'OC-EXP-DOS', pruebas.v('prov'));
select pruebas.ok('El frente sigue incompleto al comprar la requisición nueva',
  not exists (select 1 from public.frentes_completos(pruebas.v('pa')) where frente_id = pruebas.v('frente_08')));
reset role;

select count(*) filter (where ok) as aprobadas, count(*) filter (where not ok) as fallidas from pruebas.resultados;
select nombre, detalle from pruebas.resultados where not ok order by n;
do $$
declare
  v_fallas text;
begin
  select string_agg(nombre || ': ' || coalesce(detalle, 'resultado inesperado'), E'\n' order by n)
  into v_fallas from pruebas.resultados where not ok;
  if v_fallas is not null then raise exception E'Fallaron pruebas de expediente:\n%', v_fallas; end if;
end;
$$;
rollback;
