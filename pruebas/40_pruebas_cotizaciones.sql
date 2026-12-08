-- Usa los materiales y usuarios ficticios de 10_pruebas_flujos.sql.
begin;

-- 10_pruebas_flujos.sql deja desactivado al técnico; aquí se prueba con él activo (se deshace al final).
update public.perfiles set activo = true where id = pruebas.v('tecnico');

select pruebas.usuario('admin');
select set_config('request.jwt.claims', '{"aal":"aal2"}', false);
set role authenticated;
insert into public.proyectos (codigo, nombre, cliente)
values ('DEMO-COT', 'Comparativo de proveedores (ficticio)', 'la empresa');
select pruebas.guardar('proy_cot', id) from public.proyectos where codigo = 'DEMO-COT';

insert into public.proyecto_miembros (proyecto_id, usuario_id, rol, ver_costos, aprobar_requisiciones)
values
  (pruebas.v('proy_cot'), pruebas.v('compras'), 'compras', false, true),
  (pruebas.v('proy_cot'), pruebas.v('gerente'), 'gerente', true, false),
  (pruebas.v('proy_cot'), pruebas.v('residente'), 'residente', true, false),
  (pruebas.v('proy_cot'), pruebas.v('bodeguero'), 'bodeguero', false, false),
  (pruebas.v('proy_cot'), pruebas.v('tecnico'), 'tecnico', true, false);

with nuevas as (
  insert into public.proveedores (nombre, tipo)
  values ('Proveedor A (ficticio)', 'empresa'), ('Proveedor B (ficticio)', 'empresa'), ('Proveedor C (ficticio)', 'empresa')
  returning id, nombre
)
select pruebas.guardar('prov_cot_' || split_part(nombre, ' ', 2), id) from nuevas;

insert into public.material_proveedores (material_id, proveedor_id, precio_lista, unidad, fecha_precio)
values (pruebas.v('thhn'), pruebas.v('prov_cot_B'), 7, 'm', current_date - 30);
select pruebas.guardar('precio_cot_previo', id)
from public.material_proveedores where material_id = pruebas.v('thhn') and proveedor_id = pruebas.v('prov_cot_B');

select public.registrar_carga_inicial(pruebas.v('proy_cot'), jsonb_build_array(
  jsonb_build_object('material_id', pruebas.v('thhn'), 'cantidad', 3, 'unidad', 'rollo', 'costo_unitario', 80)));
reset role;

select pruebas.usuario('residente');
set role authenticated;
with nuevas as (
  insert into public.requisiciones (proyecto_id, titulo)
  select pruebas.v('proy_cot'), titulo
  from (values ('principal'), ('borrador'), ('enviada'), ('rechazada'), ('sin_oferta')) as datos(titulo)
  returning id, titulo
)
select pruebas.guardar('req_cot_' || titulo, id) from nuevas;

with nuevas as (
  insert into public.requisicion_lineas (requisicion_id, material_id, cantidad, unidad)
  values
    (pruebas.v('req_cot_principal'), pruebas.v('thhn'), 2, 'rollo'),
    (pruebas.v('req_cot_principal'), pruebas.v('brk'), 3, 'u'),
    (pruebas.v('req_cot_borrador'), pruebas.v('brk'), 1, 'u'),
    (pruebas.v('req_cot_enviada'), pruebas.v('brk'), 1, 'u'),
    (pruebas.v('req_cot_rechazada'), pruebas.v('brk'), 1, 'u'),
    (pruebas.v('req_cot_sin_oferta'), pruebas.v('caja'), 1, 'u')
  returning id, requisicion_id, unidad
)
select pruebas.guardar(case
  when requisicion_id = pruebas.v('req_cot_principal') then 'linea_cot_' || unidad
  when requisicion_id = pruebas.v('req_cot_enviada') then 'linea_cot_ajena'
  else 'linea_cot_' || requisicion_id::text
end, id) from nuevas;
select public.enviar_requisicion(pruebas.v('req_cot_principal'));
select public.enviar_requisicion(pruebas.v('req_cot_enviada'));
select public.enviar_requisicion(pruebas.v('req_cot_rechazada'));
select public.enviar_requisicion(pruebas.v('req_cot_sin_oferta'));
reset role;

select pruebas.usuario('compras');
set role authenticated;
select public.decidir_requisicion(pruebas.v('req_cot_rechazada'), false, 'Prueba ficticia');
select public.decidir_requisicion(pruebas.v('req_cot_principal'), true);
select public.decidir_requisicion(pruebas.v('req_cot_sin_oferta'), true);

select pruebas.falla('no se cotiza en borrador',
  format('insert into public.cotizaciones (requisicion_id, proveedor_id, transporte) values (%L,%L,''incluido'')',
    pruebas.v('req_cot_borrador'), pruebas.v('prov_cot_A')), 'Solo se cotiza una requisición aprobada');
select pruebas.falla('no se cotiza una requisición enviada',
  format('insert into public.cotizaciones (requisicion_id, proveedor_id, transporte) values (%L,%L,''incluido'')',
    pruebas.v('req_cot_enviada'), pruebas.v('prov_cot_A')), 'Solo se cotiza una requisición aprobada');
select pruebas.falla('no se cotiza una requisición rechazada',
  format('insert into public.cotizaciones (requisicion_id, proveedor_id, transporte) values (%L,%L,''incluido'')',
    pruebas.v('req_cot_rechazada'), pruebas.v('prov_cot_A')), 'Solo se cotiza una requisición aprobada');

select pruebas.guardar('oferta_A', public.guardar_cotizacion(
  pruebas.v('req_cot_principal'),
  jsonb_build_object('proveedor_id', pruebas.v('prov_cot_A'), 'referencia', 'F-A',
    'valida_hasta', current_date, 'credito_dias', 0, 'entrega_dias', 1,
    'transporte', 'recoger', 'costo_transporte_usd', 5),
  jsonb_build_array(
    jsonb_build_object('linea_id', pruebas.v('linea_cot_rollo'), 'precio_unitario', 40),
    jsonb_build_object('linea_id', pruebas.v('linea_cot_u'), 'precio_unitario', 10))));

with nuevas as (
  insert into public.cotizaciones (requisicion_id, proveedor_id, credito_dias, entrega_dias,
    transporte, costo_transporte_usd, valida_hasta)
  values
    (pruebas.v('req_cot_principal'), pruebas.v('prov_cot_B'), 30, 4, 'incluido', 25, current_date - 1),
    (pruebas.v('req_cot_principal'), pruebas.v('prov_cot_C'), 0, 2, 'cobrado', 4, null)
  returning id, proveedor_id
)
select pruebas.guardar(case when proveedor_id = pruebas.v('prov_cot_B') then 'oferta_B' else 'oferta_C' end, id)
from nuevas;

insert into public.cotizacion_lineas (cotizacion_id, linea_id, precio_unitario)
values
  (pruebas.v('oferta_B'), pruebas.v('linea_cot_rollo'), 50),
  (pruebas.v('oferta_B'), pruebas.v('linea_cot_u'), 12),
  (pruebas.v('oferta_C'), pruebas.v('linea_cot_rollo'), 1);

with editada as (
  update public.cotizaciones set notas = 'Oferta ficticia editada'
  where id = pruebas.v('oferta_B') returning id
)
select pruebas.ok('Compras edita su cotización aprobada', (select count(*) from editada) = 1);

select pruebas.falla('no se repite proveedor y requisición',
  format('insert into public.cotizaciones (requisicion_id, proveedor_id, transporte) values (%L,%L,''incluido'')',
    pruebas.v('req_cot_principal'), pruebas.v('prov_cot_A')), 'unique constraint');
select pruebas.falla('se rechaza la línea de otra requisición',
  format('insert into public.cotizacion_lineas (cotizacion_id, linea_id, precio_unitario) values (%L,%L,1)',
    pruebas.v('oferta_A'), pruebas.v('linea_cot_ajena')), 'La línea no pertenece');
select pruebas.falla('la app no cambia la elegida con update',
  format('update public.cotizaciones set elegida = true where id = %L', pruebas.v('oferta_A')), 'permission denied');

select pruebas.ok('Compras lee las tres ofertas aunque no tenga «ver costos»',
  (select count(*) from public.cotizaciones) = 3 and (select count(*) from public.cotizacion_lineas) = 5);
select pruebas.falla('un error de línea revierte toda la edición de la oferta',
  format('select public.guardar_cotizacion(%L, %L, %L, %L)', pruebas.v('req_cot_principal'),
    jsonb_build_object('proveedor_id', pruebas.v('prov_cot_A'), 'referencia', 'No debe guardarse',
      'fecha', current_date, 'credito_dias', 0, 'entrega_dias', 1, 'transporte', 'incluido', 'costo_transporte_usd', 0),
    jsonb_build_array(jsonb_build_object('linea_id', pruebas.v('linea_cot_ajena'), 'precio_unitario', 1)),
    pruebas.v('oferta_A')), 'La línea no pertenece');
select pruebas.ok('la edición fallida conserva el encabezado y sus dos líneas',
  (select referencia = 'F-A' from public.cotizaciones where id = pruebas.v('oferta_A'))
  and (select count(*) = 2 from public.cotizacion_lineas where cotizacion_id = pruebas.v('oferta_A')));
select pruebas.ok('A completa suma el viaje, es la más barata y vence hoy',
  (select subtotal_usd = 110 and transporte_usd = 5 and total_usd = 115 and completa and mas_barata
     and lineas_cotizadas = 2 and lineas_totales = 2 and not vencida
   from public.comparativo_cotizaciones(pruebas.v('req_cot_principal')) where cotizacion_id = pruebas.v('oferta_A')));
select pruebas.ok('B completa tiene 30 días de crédito, transporte incluido y ya venció',
  (select subtotal_usd = 136 and transporte_usd = 0 and total_usd = 136 and completa and not mas_barata
     and credito_dias = 30 and entrega_dias = 4 and vencida
   from public.comparativo_cotizaciones(pruebas.v('req_cot_principal')) where cotizacion_id = pruebas.v('oferta_B')));
select pruebas.ok('C cobra flete y su total parcial queda fuera de la comparación de ofertas completas',
  (select subtotal_usd = 2 and transporte_usd = 4 and total_usd = 6 and not completa and not mas_barata
     and lineas_cotizadas = 1 and lineas_totales = 2 and not vencida
   from public.comparativo_cotizaciones(pruebas.v('req_cot_principal')) where cotizacion_id = pruebas.v('oferta_C')));
select pruebas.ok('una sola oferta completa es la más barata',
  (select count(*) filter (where mas_barata) = 1 from public.comparativo_cotizaciones(pruebas.v('req_cot_principal'))));
select pruebas.falla('B requiere motivo',
  format('select public.elegir_cotizacion(%L, ''  '')', pruebas.v('oferta_B')), 'Indica por qué eliges');
select pruebas.falla('la oferta parcial requiere motivo',
  format('select public.elegir_cotizacion(%L)', pruebas.v('oferta_C')), 'Indica por qué eliges');

select public.elegir_cotizacion(pruebas.v('oferta_B'), 'Crédito a 30 días');
select pruebas.ok('B queda elegida con motivo, persona y fecha',
  (select elegida and motivo_eleccion = 'Crédito a 30 días' and elegida_por = pruebas.v('compras') and elegida_en is not null
   from public.cotizaciones where id = pruebas.v('oferta_B')));
with borrada as (
  delete from public.cotizaciones where id = pruebas.v('oferta_B') returning id
)
select pruebas.ok('Compras no borra la elegida', not exists (select 1 from borrada));
select public.elegir_cotizacion(pruebas.v('oferta_A'));
select pruebas.ok('cambiar elección desmarca la anterior y limpia el motivo',
  (select array_agg(id) filter (where elegida) = array[pruebas.v('oferta_A')]
      and count(*) filter (where id = pruebas.v('oferta_B') and motivo_eleccion is null) = 1
   from public.cotizaciones));
select public.elegir_cotizacion(pruebas.v('oferta_B'), 'Crédito a 30 días');
reset role;

update public.proyectos set estado = 'archivado', archivado_en = now(), archivado_por = pruebas.v('admin')
where id = pruebas.v('proy_cot');
set role authenticated;
select pruebas.falla('Compras no elige en un proyecto archivado',
  format('select public.elegir_cotizacion(%L)', pruebas.v('oferta_A')), 'proyecto está archivado');
with editada as (
  update public.cotizaciones set notas = 'Proyecto archivado' where id = pruebas.v('oferta_A') returning id
)
select pruebas.ok('Compras no edita en un proyecto archivado', not exists (select 1 from editada));
reset role;
update public.proyectos set estado = 'activo', archivado_en = null, archivado_por = null
where id = pruebas.v('proy_cot');

select pruebas.falla('el índice impide guardar dos elegidas',
  format('update public.cotizaciones set elegida = true where id = %L', pruebas.v('oferta_A')), 'unique constraint');

select pruebas.usuario('residente');
set role authenticated;
select pruebas.ok('Residente con costos no lee las cotizaciones ni sus líneas',
  not exists (select 1 from public.cotizaciones) and not exists (select 1 from public.cotizacion_lineas));
select pruebas.falla('Residente no llama al comparativo',
  format('select * from public.comparativo_cotizaciones(%L)', pruebas.v('req_cot_principal')), 'No tienes acceso');
reset role;
select pruebas.usuario('bodeguero');
set role authenticated;
select pruebas.ok('Bodega no lee las cotizaciones ni sus líneas',
  not exists (select 1 from public.cotizaciones) and not exists (select 1 from public.cotizacion_lineas));
select pruebas.falla('Bodega no llama al comparativo',
  format('select * from public.comparativo_cotizaciones(%L)', pruebas.v('req_cot_principal')), 'No tienes acceso');
reset role;
select pruebas.usuario('tecnico');
set role authenticated;
select pruebas.ok('Técnico con costos tampoco lee las cotizaciones ni sus líneas',
  not exists (select 1 from public.cotizaciones) and not exists (select 1 from public.cotizacion_lineas));
select pruebas.falla('Técnico no llama al comparativo',
  format('select * from public.comparativo_cotizaciones(%L)', pruebas.v('req_cot_principal')), 'No tienes acceso');
select pruebas.ok('el presupuesto de un Técnico con costos mantiene la estimación sin la oferta elegida',
  (select por_comprar_usd = 160 and lineas_estimadas = 1 and lineas_sin_precio = 2
   from public.estado_presupuesto_frentes(pruebas.v('proy_cot')) where frente_id is null));
reset role;

select pruebas.usuario('gerente');
set role authenticated;
select pruebas.ok('Gerencia con costos lee encabezados, líneas y comparativo',
  (select count(*) from public.cotizaciones) = 3 and (select count(*) from public.cotizacion_lineas) = 5
  and (select count(*) from public.comparativo_cotizaciones(pruebas.v('req_cot_principal'))) = 3);
select pruebas.ok('Gerencia con costos lee la bitácora de ambas tablas',
  (select count(distinct tabla) = 2 from public.bitacora
   where proyecto_id = pruebas.v('proy_cot') and tabla in ('cotizaciones', 'cotizacion_lineas')));
select pruebas.ok('Por comprar usa B en unidad base y solo queda sin precio la requisición sin oferta',
  (select por_comprar_usd = 136 and lineas_estimadas = 0 and lineas_sin_precio = 1
   from public.estado_presupuesto_frentes(pruebas.v('proy_cot')) where frente_id is null));
select pruebas.falla('Gerencia no crea ofertas',
  format('insert into public.cotizaciones (requisicion_id, proveedor_id, transporte) values (%L,%L,''incluido'')',
    pruebas.v('req_cot_sin_oferta'), pruebas.v('prov_cot_A')), 'Solo el área de compras');
with editada as (
  update public.cotizaciones set notas = 'Sin permiso' where id = pruebas.v('oferta_A') returning id
)
select pruebas.ok('Gerencia no edita ofertas', not exists (select 1 from editada));
select pruebas.falla('Gerencia no elige ofertas',
  format('select public.elegir_cotizacion(%L)', pruebas.v('oferta_A')), 'Solo el área de compras');
reset role;

select pruebas.usuario('admin');
select set_config('request.jwt.claims', '{"aal":"aal2"}', false);
set role authenticated;
select pruebas.ok('Admin lee encabezados, líneas y comparativo',
  (select count(*) from public.cotizaciones) = 3 and (select count(*) from public.cotizacion_lineas) = 5
  and (select count(*) from public.comparativo_cotizaciones(pruebas.v('req_cot_principal'))) = 3);
select pruebas.falla('Admin sin rol Compras no elige',
  format('select public.elegir_cotizacion(%L)', pruebas.v('oferta_A')), 'Solo el área de compras');
reset role;

select pruebas.usuario('compras');
set role authenticated;
with borrada as (
  delete from public.cotizaciones where id = pruebas.v('oferta_C') returning id
)
select pruebas.ok('Compras borra una oferta que no está elegida', (select count(*) from borrada) = 1);
select pruebas.ok('al borrar la oferta se quitan sus líneas',
  not exists (select 1 from public.cotizacion_lineas where cotizacion_id = pruebas.v('oferta_C')));
-- Vuelve a cargar la oferta parcial para probar después el bloqueo de borrado.
with nueva as (
  insert into public.cotizaciones (requisicion_id, proveedor_id, transporte)
  values (pruebas.v('req_cot_principal'), pruebas.v('prov_cot_C'), 'incluido') returning id
)
select pruebas.guardar('oferta_C', id) from nueva;
select pruebas.falla('la OC rechaza un proveedor distinto al elegido',
  format('select public.marcar_requisicion_comprada(%L, ''OC-COT'', %L)',
    pruebas.v('req_cot_principal'), pruebas.v('prov_cot_A')), 'La orden debe ir al proveedor');
select public.marcar_requisicion_comprada(pruebas.v('req_cot_principal'), 'OC-COT', pruebas.v('prov_cot_B'),
  jsonb_build_array(jsonb_build_object('linea_id', pruebas.v('linea_cot_rollo'), 'cantidad_comprada', 2)));
select pruebas.ok('la OC queda vinculada a la oferta elegida',
  (select estado = 'comprada' and cotizacion_id = pruebas.v('oferta_B') and proveedor_id = pruebas.v('prov_cot_B')
   from public.requisiciones where id = pruebas.v('req_cot_principal')));
select pruebas.ok('el precio de lista actualiza la fila con SKU nulo sin duplicarla',
  (select count(*) = 1 and bool_and(id = pruebas.v('precio_cot_previo') and precio_lista = 50
      and unidad = 'rollo' and fecha_precio = current_date)
   from public.material_proveedores where material_id = pruebas.v('thhn')
     and proveedor_id = pruebas.v('prov_cot_B') and sku is null));
select pruebas.ok('se registra historial también para líneas omitidas del JSON',
  (select precio_lista = 12 and unidad = 'u' and fecha_precio = current_date
   from public.material_proveedores where material_id = pruebas.v('brk')
     and proveedor_id = pruebas.v('prov_cot_B') and sku is null));
select pruebas.falla('no se crea una oferta después de la OC',
  format('insert into public.cotizaciones (requisicion_id, proveedor_id, transporte) values (%L,%L,''incluido'')',
    pruebas.v('req_cot_principal'), pruebas.v('prov_cot_A')), 'Solo se cotiza una requisición aprobada');
with editada as (
  update public.cotizaciones set notas = 'Fuera de estado' where id = pruebas.v('oferta_B') returning id
), borrada as (
  delete from public.cotizaciones where id = pruebas.v('oferta_C') returning id
), linea as (
  update public.cotizacion_lineas set precio_unitario = 1 where cotizacion_id = pruebas.v('oferta_B') returning linea_id
)
select pruebas.ok('después de comprar no se editan ni se borran las ofertas o sus precios',
  not exists (select 1 from editada) and not exists (select 1 from borrada) and not exists (select 1 from linea));

select public.marcar_requisicion_comprada(pruebas.v('req_cot_sin_oferta'), 'OC-SIN-OFERTA', pruebas.v('prov_cot_A'),
  (select jsonb_build_array(jsonb_build_object('linea_id', id, 'precio_unitario', 3))
   from public.requisicion_lineas where requisicion_id = pruebas.v('req_cot_sin_oferta')));
select pruebas.ok('la OC sin oferta queda comprada con el precio enviado y sin vínculo',
  (select estado = 'comprada' and cotizacion_id is null and proveedor_id = pruebas.v('prov_cot_A')
   from public.requisiciones where id = pruebas.v('req_cot_sin_oferta'))
  and (select precio_lista = 3 from public.material_proveedores
       where material_id = pruebas.v('caja') and proveedor_id = pruebas.v('prov_cot_A') and sku is null));
reset role;

select pruebas.usuario('gerente');
set role authenticated;
select pruebas.ok('la OC tomó los dos precios de B y convirtió el rollo a metros',
  (select precio_unitario_base = 0.5 from public.requisicion_precios where linea_id = pruebas.v('linea_cot_rollo'))
  and (select precio_unitario_base = 12 from public.requisicion_precios where linea_id = pruebas.v('linea_cot_u')));
reset role;
select pruebas.usuario('residente');
set role authenticated;
select pruebas.ok('Residente con costos no ve los precios de la OC ligada',
  not exists (select 1 from public.requisicion_precios where linea_id in (pruebas.v('linea_cot_rollo'), pruebas.v('linea_cot_u'))));
reset role;

select pruebas.ok('la app no asigna el vínculo de la OC directamente',
  not has_column_privilege('authenticated', 'public.requisiciones', 'cotizacion_id', 'insert')
  and not has_column_privilege('authenticated', 'public.requisiciones', 'cotizacion_id', 'update'));

select pruebas.ok('solo authenticated ejecuta las funciones de cotizaciones',
  not has_function_privilege('anon', 'public.comparativo_cotizaciones(uuid)', 'execute')
  and not has_function_privilege('anon', 'public.elegir_cotizacion(uuid,text)', 'execute')
  and not has_function_privilege('service_role', 'public.guardar_cotizacion(uuid,jsonb,jsonb,uuid)', 'execute'));
select pruebas.ok('las dos tablas se publican en tiempo real',
  (select count(*) = 2 from pg_publication_tables
   where pubname = 'supabase_realtime' and schemaname = 'public' and tablename in ('cotizaciones', 'cotizacion_lineas')));

select count(*) filter (where ok) as aprobadas, count(*) filter (where not ok) as fallidas
from pruebas.resultados;
select nombre, detalle from pruebas.resultados where not ok order by n;
do $$
declare
  v_fallas text;
begin
  select string_agg(nombre || ': ' || coalesce(detalle, 'resultado inesperado'), E'\n' order by n)
  into v_fallas from pruebas.resultados where not ok;
  if v_fallas is not null then
    raise exception E'Fallaron pruebas de cotizaciones:\n%', v_fallas;
  end if;
end;
$$;
rollback;
