-- Usa los materiales y usuarios ficticios de 10_pruebas_flujos.sql.
begin;

with nuevo as (
  insert into auth.users (email, raw_user_meta_data)
  values ('transporte@demo.test', '{"nombre":"Transporte Demo"}') returning id
)
select pruebas.guardar('transporte', id) from nuevo;

select pruebas.usuario('admin');
select set_config('request.jwt.claims', '{"aal":"aal2"}', false);
set role authenticated;
insert into public.proyecto_miembros (proyecto_id, usuario_id, rol)
values (pruebas.v('pa'), pruebas.v('transporte'), 'transporte'),
       (pruebas.v('pb'), pruebas.v('transporte'), 'transporte');
select pruebas.falla('Transporte no admite «ver costos»',
  format('update public.proyecto_miembros set ver_costos = true where proyecto_id = %L and usuario_id = %L',
    pruebas.v('pa'), pruebas.v('transporte')), 'transporte_sin_permisos');
select pruebas.falla('Transporte tampoco admite exportación',
  format('update public.proyecto_miembros set exportar = true where proyecto_id = %L and usuario_id = %L',
    pruebas.v('pa'), pruebas.v('transporte')), 'transporte_sin_permisos');

with nuevo as (
  insert into public.proveedores (nombre, tipo, contacto, telefono)
  values ('Proveedor Recepción Demo (ficticio)', 'empresa', 'Contacto Demo', '0000-0000')
  returning id
)
select pruebas.guardar('prov_recepcion', id) from nuevo;
reset role;

-- La OC principal tiene un material para cada escenario, incluido un caso exacto.
select pruebas.usuario('residente');
set role authenticated;
with nuevas as (
  insert into public.requisiciones (proyecto_id, titulo, necesaria_para)
  select pruebas.v('pa'), titulo, current_date + 3
  from (values ('recepcion_demo'), ('exacta_demo'), ('danada_demo'), ('aprobada_demo')) as datos(titulo)
  returning id, titulo
)
select pruebas.guardar(titulo, id) from nuevas;
with nuevas as (
  insert into public.requisicion_lineas (requisicion_id, material_id, cantidad, unidad)
  values (pruebas.v('recepcion_demo'), pruebas.v('thhn'), 2, 'rollo'),
         (pruebas.v('recepcion_demo'), pruebas.v('brk'), 5, 'u'),
         (pruebas.v('exacta_demo'), pruebas.v('caja'), 2, 'u'),
         (pruebas.v('danada_demo'), pruebas.v('brk'), 2, 'u'),
         (pruebas.v('aprobada_demo'), pruebas.v('brk'), 1, 'u')
  returning id, requisicion_id, material_id
)
select pruebas.guardar(case
  when requisicion_id = pruebas.v('exacta_demo') then 'rl_exacta'
  when requisicion_id = pruebas.v('danada_demo') then 'rl_danada'
  when requisicion_id = pruebas.v('aprobada_demo') then 'rl_aprobada'
  when material_id = pruebas.v('thhn') then 'rl_cable' else 'rl_breaker' end, id)
from nuevas;
select public.enviar_requisicion(pruebas.v('recepcion_demo'));
select public.enviar_requisicion(pruebas.v('exacta_demo'));
select public.enviar_requisicion(pruebas.v('danada_demo'));
select public.enviar_requisicion(pruebas.v('aprobada_demo'));
reset role;

select pruebas.usuario('compras');
set role authenticated;
select public.decidir_requisicion(pruebas.v('recepcion_demo'), true);
select public.decidir_requisicion(pruebas.v('exacta_demo'), true);
select public.decidir_requisicion(pruebas.v('danada_demo'), true);
select public.decidir_requisicion(pruebas.v('aprobada_demo'), true);
select pruebas.guardar('cot_recepcion', public.guardar_cotizacion(pruebas.v('recepcion_demo'),
  jsonb_build_object('proveedor_id', pruebas.v('prov_recepcion'), 'transporte', 'recoger',
    'credito_dias', 0, 'entrega_dias', 1, 'costo_transporte_usd', 0),
  jsonb_build_array(jsonb_build_object('linea_id', pruebas.v('rl_cable'), 'precio_unitario', 60),
                    jsonb_build_object('linea_id', pruebas.v('rl_breaker'), 'precio_unitario', 8))));
select public.elegir_cotizacion(pruebas.v('cot_recepcion'));
select public.marcar_requisicion_comprada(pruebas.v('recepcion_demo'), 'OC-RECEPCION', pruebas.v('prov_recepcion'));
select public.marcar_requisicion_comprada(pruebas.v('exacta_demo'), 'OC-EXACTA', pruebas.v('prov_recepcion'),
  jsonb_build_array(jsonb_build_object('linea_id', pruebas.v('rl_exacta'), 'cantidad_comprada', 2, 'precio_unitario', 2)));
select public.marcar_requisicion_comprada(pruebas.v('danada_demo'), 'OC-DANADA', pruebas.v('prov_recepcion'),
  jsonb_build_array(jsonb_build_object('linea_id', pruebas.v('rl_danada'), 'cantidad_comprada', 2, 'precio_unitario', 8)));

insert into public.material_proveedores (material_id, proveedor_id, sku, descripcion_proveedor, fecha_precio)
values (pruebas.v('thhn'), pruebas.v('prov_recepcion'), 'ANTERIOR-DEMO', 'Nombre anterior', current_date - 30),
       (pruebas.v('thhn'), pruebas.v('prov_recepcion'), 'RECIENTE-DEMO', 'Conductor negro calibre 12', current_date + 1),
       (pruebas.v('thhn'), pruebas.v('prov'), 'OTRO-DEMO', 'Nombre de otro proveedor', current_date + 2);
select pruebas.falla('Compras consulta la lista pero no marca recogido',
  format('select public.registrar_recoleccion(%L)', pruebas.v('recepcion_demo')), 'registran recolecciones');
reset role;

-- Copia comprada para probar el rechazo en un proyecto archivado.
with nueva as (
  insert into public.requisiciones (proyecto_id, estado, titulo, creado_por)
  values (pruebas.v('pb'), 'comprada', 'OC archivada ficticia', pruebas.v('residente')) returning id
)
select pruebas.guardar('comprada_archivada', id) from nueva;
update public.proyectos set estado = 'archivado', archivado_en = now(), archivado_por = pruebas.v('admin')
where id = pruebas.v('pb');

insert into storage.objects (bucket_id, name)
values ('comprobantes', pruebas.v('pa')::text || '/2026/factura-ficticia.jpg');

select pruebas.usuario('transporte');
set role authenticated;
select pruebas.ok('Transporte ve su proyecto y el catálogo',
  exists (select 1 from public.proyectos where id = pruebas.v('pa'))
  and exists (select 1 from public.materiales where id = pruebas.v('thhn')));
select pruebas.ok('Transporte no ve costos, precios ni cotizaciones',
  not exists (select 1 from public.v_costos_proyecto)
  and not exists (select 1 from public.requisicion_precios)
  and not exists (select 1 from public.material_proveedores)
  and not exists (select 1 from public.cotizaciones)
  and not exists (select 1 from public.cotizacion_lineas));
select pruebas.ok('Transporte no lee requisiciones, movimientos ni fotos de entrada directamente',
  not exists (select 1 from public.requisiciones)
  and not exists (select 1 from public.movimientos)
  and not exists (select 1 from storage.objects where bucket_id = 'comprobantes'));
select pruebas.falla('Transporte no registra entradas',
  format('select public.registrar_entrada(%L, %L, %L, %L, %L, %L)',
    pruebas.v('pa'), pruebas.v('prov_recepcion'), 'factura', 'REC-FICTICIA', pruebas.v('pa')::text || '/2026/foto.jpg', '[]'),
  'registran entradas');
select pruebas.falla('Transporte no registra salidas',
  format('select public.registrar_salida(%L, %L, %L)', pruebas.v('pa'), '[]', 'Ficticio'), 'registran salidas');
select pruebas.falla('Transporte no pide material',
  format('insert into public.requisiciones (proyecto_id, titulo) values (%L, %L)', pruebas.v('pa'), 'Ficticia'),
  'row-level security');
select pruebas.falla('Transporte no recoge una requisición aprobada',
  format('select public.registrar_recoleccion(%L)', pruebas.v('aprobada_demo')), 'estado "comprada"');
select pruebas.falla('Transporte no recoge una requisición recibida',
  format('select public.registrar_recoleccion(%L)', pruebas.v('req')), 'estado "comprada"');
select pruebas.falla('Transporte no registra recolección en un proyecto archivado',
  format('select public.registrar_recoleccion(%L)', pruebas.v('comprada_archivada')), 'archivado');
select pruebas.falla('Transporte no sube fotos a la carpeta de comprobantes ordinarios',
  format('insert into storage.objects (bucket_id, name) values (%L, %L)',
    'comprobantes', pruebas.v('pa')::text || '/2026/no-permitida.jpg'), 'row-level security');
select pruebas.falla('se rechaza la foto de otro proyecto',
  format('select public.registrar_recoleccion(%L, null, %L)',
    pruebas.v('recepcion_demo'), pruebas.v('pb')::text || '/recolecciones/foto.jpg'), 'no corresponde');

select pruebas.ok('por_recoger devuelve datos de la OC, proveedor y cantidad en ambas unidades',
  exists (select 1 from public.por_recoger(pruebas.v('pa'))
    where requisicion_id = pruebas.v('recepcion_demo') and numero_oc = 'OC-RECEPCION'
      and material_codigo = 'CAB-THHN-12' and material_descripcion = 'Cable THHN #12 negro (ficticio)'
      and descripcion_proveedor = 'Conductor negro calibre 12'
      and proveedor_contacto = 'Contacto Demo' and proveedor_telefono = '0000-0000' and transporte = 'recoger'
      and cantidad_pendiente = 2 and unidad = 'rollo' and cantidad_pendiente_base = 200 and unidad_base = 'm'));
select pruebas.ok('por_recoger solo devuelve líneas compradas y pendientes',
  (select count(*) = 4 from public.por_recoger(pruebas.v('pa')))
  and not exists (select 1 from public.por_recoger(pruebas.v('pa'))
    where requisicion_id in (pruebas.v('aprobada_demo'), pruebas.v('req'))));
select pruebas.ok('por_recoger tiene únicamente las columnas operativas',
  (select array_agg(clave order by clave) from jsonb_object_keys(
    (select to_jsonb(p) from public.por_recoger(pruebas.v('pa')) p limit 1)) as k(clave)) = array[
      'cantidad_pendiente', 'cantidad_pendiente_base', 'descripcion_proveedor', 'frente',
      'material_codigo', 'material_descripcion', 'necesaria_para', 'numero', 'numero_oc',
      'proveedor', 'proveedor_contacto', 'proveedor_telefono', 'recogido_sin_recibir', 'requisicion_id', 'titulo',
      'transporte', 'ultima_recoleccion_en', 'ultima_recoleccion_por', 'unidad', 'unidad_base']);

insert into storage.objects (bucket_id, name)
values ('comprobantes', pruebas.v('pa')::text || '/recolecciones/2026/entrega-ficticia.jpg');
select pruebas.guardar('recoleccion_demo', public.registrar_recoleccion(pruebas.v('recepcion_demo'),
  '  Primera visita  ', pruebas.v('pa')::text || '/recolecciones/2026/entrega-ficticia.jpg'));
select public.registrar_recoleccion(pruebas.v('recepcion_demo'));
select pruebas.ok('Transporte guarda más de una recolección, con autor, proyecto, nota y foto',
  (select count(*) = 2 from public.recolecciones where requisicion_id = pruebas.v('recepcion_demo'))
  and exists (select 1 from public.recolecciones where id = pruebas.v('recoleccion_demo')
    and proyecto_id = pruebas.v('pa') and recogido_por = pruebas.v('transporte')
    and notas = 'Primera visita' and foto_ruta like '%/entrega-ficticia.jpg'));
select pruebas.ok('Transporte ve la última recolección y la hoja de entrega',
  exists (select 1 from public.por_recoger(pruebas.v('pa')) where requisicion_id = pruebas.v('recepcion_demo')
    and ultima_recoleccion_en is not null and ultima_recoleccion_por = 'Transporte Demo' and recogido_sin_recibir)
  and exists (select 1 from storage.objects where name like '%/entrega-ficticia.jpg'));
reset role;

select pruebas.usuario('bodeguero');
set role authenticated;
select pruebas.ok('Bodega obtiene nombres del proveedor sin acceso a precios',
  (select descripcion_proveedor = 'Conductor negro calibre 12' from public.descripciones_proveedor_oc(
    pruebas.v('recepcion_demo'), array[pruebas.v('thhn')]))
  and not exists (select 1 from public.material_proveedores));

select pruebas.guardar('entrada_recepcion_parcial', public.registrar_entrada(
  pruebas.v('pa'), pruebas.v('prov_recepcion'), 'remision', 'REM-DEMO-1', pruebas.v('pa')::text || '/2026/rec1.jpg',
  jsonb_build_array(
    jsonb_build_object('material_id', pruebas.v('thhn'), 'cantidad', 1, 'unidad', 'rollo',
      'requisicion_linea_id', pruebas.v('rl_cable'), 'descripcion_hoja', '  Cable 12 negro  ', 'diferencia_nota', 'Se espera el otro rollo'),
    jsonb_build_object('material_id', pruebas.v('brk'), 'cantidad', 5, 'unidad', 'u',
      'requisicion_linea_id', pruebas.v('rl_breaker'), 'diferencia_tipo', 'danado', 'diferencia_nota', 'Empaque golpeado'),
    jsonb_build_object('material_id', pruebas.v('caja'), 'cantidad', 1, 'unidad', 'u')),
  pruebas.v('recepcion_demo')));
select pruebas.ok('entrada parcial registra el faltante y guarda el texto de la hoja',
  exists (select 1 from public.entrada_diferencias where movimiento_id = pruebas.v('entrada_recepcion_parcial')
    and material_id = pruebas.v('thhn') and requisicion_linea_id = pruebas.v('rl_cable') and tipo = 'faltante'
    and cantidad_pedida_base = 200 and cantidad_recibida_base = 100 and descripcion_hoja = 'Cable 12 negro'
    and nota = 'Se espera el otro rollo' and creado_por = pruebas.v('bodeguero')));
select pruebas.ok('cantidad exacta y dañada registra diferencia',
  exists (select 1 from public.entrada_diferencias where movimiento_id = pruebas.v('entrada_recepcion_parcial')
    and tipo = 'danado' and cantidad_pedida_base = 5 and cantidad_recibida_base = 5));
select pruebas.ok('material fuera de OC se registra como material distinto',
  exists (select 1 from public.entrada_diferencias where movimiento_id = pruebas.v('entrada_recepcion_parcial')
    and tipo = 'material_distinto' and requisicion_linea_id is null and cantidad_pedida_base = 0 and cantidad_recibida_base = 1));
select pruebas.ok('la entrada parcial queda por revisar',
  (select requiere_revision from public.movimientos where id = pruebas.v('entrada_recepcion_parcial')));
select pruebas.falla('Bodega no puede escribir diferencias fuera de registrar_entrada',
  'update public.entrada_diferencias set tipo = ''otro''', 'permission denied');
select pruebas.falla('Bodega no revisa una entrada',
  format('select public.revisar_entrada(%L, %L)', pruebas.v('entrada_recepcion_parcial'), 'Ficticio'),
  'revisan entradas');
reset role;

select pruebas.usuario('transporte');
set role authenticated;
select pruebas.ok('después de la entrada parcial solo queda lo que falta',
  (select count(*) = 1 and bool_and(cantidad_pendiente_base = 100 and cantidad_pendiente = 1 and not recogido_sin_recibir)
   from public.por_recoger(pruebas.v('pa')) where requisicion_id = pruebas.v('recepcion_demo'))
  and not exists (select 1 from public.entrada_diferencias));
reset role;

select pruebas.usuario('residente');
set role authenticated;
select pruebas.ok('residente ve su entrada reciente con recibido y pendiente',
  exists (select 1 from public.material_recibido_reciente(pruebas.v('pa'))
    where movimiento_id = pruebas.v('entrada_recepcion_parcial') and requisicion_id = pruebas.v('recepcion_demo')
      and cantidad_recibida = 1 and unidad = 'rollo' and cantidad_pendiente_base = 100));
reset role;

select pruebas.usuario('bodeguero');
set role authenticated;
select pruebas.guardar('entrada_recepcion_sobrante', public.registrar_entrada(
  pruebas.v('pa'), pruebas.v('prov_recepcion'), 'remision', 'REM-DEMO-2', pruebas.v('pa')::text || '/2026/rec2.jpg',
  jsonb_build_array(jsonb_build_object('material_id', pruebas.v('thhn'), 'cantidad', 120, 'unidad', 'm',
    'requisicion_linea_id', pruebas.v('rl_cable'))), pruebas.v('recepcion_demo')));
select pruebas.ok('recibir de más registra sobrante con el nuevo pendiente',
  exists (select 1 from public.entrada_diferencias where movimiento_id = pruebas.v('entrada_recepcion_sobrante')
    and tipo = 'sobrante' and cantidad_pedida_base = 100 and cantidad_recibida_base = 120));

select pruebas.guardar('entrada_recepcion_danada', public.registrar_entrada(
  pruebas.v('pa'), pruebas.v('prov_recepcion'), 'remision', 'REM-DEMO-DANO', pruebas.v('pa')::text || '/2026/rec-dano.jpg',
  jsonb_build_array(jsonb_build_object('material_id', pruebas.v('brk'), 'cantidad', 2, 'unidad', 'u',
    'requisicion_linea_id', pruebas.v('rl_danada'), 'diferencia_tipo', 'danado')), pruebas.v('danada_demo')));
select pruebas.ok('un daño con cantidad exacta basta para marcar la entrada por revisar',
  exists (select 1 from public.entrada_diferencias where movimiento_id = pruebas.v('entrada_recepcion_danada')
    and tipo = 'danado' and cantidad_pedida_base = 2 and cantidad_recibida_base = 2)
  and (select requiere_revision from public.movimientos where id = pruebas.v('entrada_recepcion_danada')));

select pruebas.guardar('entrada_recepcion_exacta', public.registrar_entrada(
  pruebas.v('pa'), pruebas.v('prov_recepcion'), 'remision', 'REM-DEMO-3', pruebas.v('pa')::text || '/2026/rec3.jpg',
  jsonb_build_array(jsonb_build_object('material_id', pruebas.v('caja'), 'cantidad', 2, 'unidad', 'u',
    'requisicion_linea_id', pruebas.v('rl_exacta'))), pruebas.v('exacta_demo')));
select pruebas.ok('entrada sin diferencias no guarda filas ni pide revisión',
  not exists (select 1 from public.entrada_diferencias where movimiento_id = pruebas.v('entrada_recepcion_exacta'))
  and not (select requiere_revision from public.movimientos where id = pruebas.v('entrada_recepcion_exacta')));
reset role;

select pruebas.usuario('compras');
set role authenticated;
select public.revisar_entrada(pruebas.v('entrada_recepcion_parcial'), 'Se consultó al proveedor');
select pruebas.ok('Compras ve las diferencias y puede revisar',
  (select count(*) = 3 from public.entrada_diferencias where movimiento_id = pruebas.v('entrada_recepcion_parcial'))
  and exists (select 1 from public.revisiones_entrada
    where movimiento_id = pruebas.v('entrada_recepcion_parcial') and revisado_por = pruebas.v('compras')));
reset role;

select pruebas.usuario('gerente');
set role authenticated;
select public.revisar_entrada(pruebas.v('entrada_recepcion_sobrante'), 'Se confirmó el sobrante');
select pruebas.ok('el gerente puede revisar',
  exists (select 1 from public.revisiones_entrada
    where movimiento_id = pruebas.v('entrada_recepcion_sobrante') and revisado_por = pruebas.v('gerente')));
reset role;

select pruebas.usuario('admin');
select set_config('request.jwt.claims', '{"aal":"aal2"}', false);
set role authenticated;
select pruebas.ok('las diferencias y recolecciones se auditan',
  exists (select 1 from public.bitacora where tabla = 'recolecciones' and registro_id = pruebas.v('recoleccion_demo')::text)
  and exists (select 1 from public.bitacora where tabla = 'entrada_diferencias'
    and despues ->> 'movimiento_id' = pruebas.v('entrada_recepcion_parcial')::text));
reset role;

select pruebas.ok('las nuevas tablas están publicadas en tiempo real',
  (select count(*) = 2 from pg_publication_tables
   where pubname = 'supabase_realtime' and schemaname = 'public'
     and tablename in ('recolecciones', 'entrada_diferencias')));
select pruebas.ok('solo una sesión autenticada ejecuta las RPC nuevas',
  not has_function_privilege('anon', 'public.por_recoger(uuid)', 'execute')
  and not has_function_privilege('service_role', 'public.registrar_recoleccion(uuid,text,text)', 'execute'));

select count(*) filter (where ok) as aprobadas, count(*) filter (where not ok) as fallidas from pruebas.resultados;
select nombre, detalle from pruebas.resultados where not ok order by n;
do $$
declare
  v_fallas text;
begin
  select string_agg(nombre || ': ' || coalesce(detalle, 'resultado inesperado'), E'\n' order by n)
  into v_fallas from pruebas.resultados where not ok;
  if v_fallas is not null then raise exception E'Fallaron pruebas de recepción:\n%', v_fallas; end if;
end;
$$;
rollback;
