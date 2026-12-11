-- Pruebas de permisos y flujos. Datos ficticios. Se corre con psql después de
-- 00_stub_supabase.sql y las migraciones. Cada prueba deja una fila en
-- pruebas.resultados; al final se listan las que fallaron.
\set ON_ERROR_STOP on
\pset pager off

-- ---------------------------------------------------------------------------
-- Utilidades de prueba
-- ---------------------------------------------------------------------------
create schema pruebas;
grant usage on schema pruebas to authenticated;
create table pruebas.resultados (n serial primary key, nombre text, ok boolean, detalle text);
grant select, insert on pruebas.resultados to authenticated;
grant usage on sequence pruebas.resultados_n_seq to authenticated;
create table pruebas.vars (nombre text primary key, valor uuid);
grant select, insert, update on pruebas.vars to authenticated;

create function pruebas.ok(p_nombre text, p_cond boolean, p_detalle text default null) returns void
language sql as $$
  insert into pruebas.resultados (nombre, ok, detalle) values (p_nombre, coalesce(p_cond, false), p_detalle)
$$;

-- Ejecuta p_sql y espera un error cuyo texto contenga p_esperado.
create function pruebas.falla(p_nombre text, p_sql text, p_esperado text) returns void
language plpgsql as $$
begin
  execute p_sql;
  perform pruebas.ok(p_nombre, false, 'no falló');
exception when others then
  perform pruebas.ok(p_nombre, sqlerrm ilike '%' || p_esperado || '%', sqlerrm);
end;
$$;

create function pruebas.v(p_nombre text) returns uuid language sql stable as $$
  select valor from pruebas.vars where nombre = p_nombre
$$;
create function pruebas.guardar(p_nombre text, p_valor uuid) returns uuid language sql as $$
  insert into pruebas.vars values (p_nombre, p_valor)
  on conflict (nombre) do update set valor = excluded.valor
  returning valor
$$;
create function pruebas.usuario(p_nombre text) returns void language sql as $$
  select set_config('request.jwt.claim.sub', pruebas.v(p_nombre)::text, false);
  select set_config('request.jwt.claims', '{"aal":"aal2"}', false);
$$;
grant execute on all functions in schema pruebas to authenticated;

-- ---------------------------------------------------------------------------
-- Usuarios ficticios (como si el admin los hubiera invitado)
-- ---------------------------------------------------------------------------
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-000000000001', 'admin@demo.test',     '{"nombre":"Admin Demo"}'),
  ('00000000-0000-0000-0000-000000000002', 'compras@demo.test',   '{"nombre":"Compras Demo"}'),
  ('00000000-0000-0000-0000-000000000003', 'gerente@demo.test',   '{"nombre":"Gerente Demo"}'),
  ('00000000-0000-0000-0000-000000000004', 'bodega@demo.test',    '{"nombre":"Bodeguero Demo"}'),
  ('00000000-0000-0000-0000-000000000005', 'residente@demo.test', '{"nombre":"Residente Demo"}'),
  ('00000000-0000-0000-0000-000000000006', 'tecnico@demo.test',   '{"nombre":"Técnico Demo"}'),
  ('00000000-0000-0000-0000-000000000007', 'lectura@demo.test',   '{"nombre":"Lectura Demo"}'),
  ('00000000-0000-0000-0000-000000000008', 'externo@demo.test',   '{"nombre":"Externo Demo"}');
insert into pruebas.vars values
  ('admin',     '00000000-0000-0000-0000-000000000001'),
  ('compras',   '00000000-0000-0000-0000-000000000002'),
  ('gerente',   '00000000-0000-0000-0000-000000000003'),
  ('bodeguero', '00000000-0000-0000-0000-000000000004'),
  ('residente', '00000000-0000-0000-0000-000000000005'),
  ('tecnico',   '00000000-0000-0000-0000-000000000006'),
  ('lectura',   '00000000-0000-0000-0000-000000000007'),
  ('externo',   '00000000-0000-0000-0000-000000000008');
select pruebas.ok('perfiles creados por trigger', (select count(*) from public.perfiles) = 8);
update public.perfiles set es_admin = true where correo = 'admin@demo.test';

-- ---------------------------------------------------------------------------
-- Configuración inicial como administrador
-- ---------------------------------------------------------------------------
select pruebas.usuario('admin');
set role authenticated;

insert into public.unidades values
  ('m', 'metro', 'longitud'), ('u', 'unidad', 'conteo'),
  ('rollo', 'rollo', 'longitud'), ('caja', 'caja', 'conteo');
insert into public.proyectos (codigo, nombre, cliente) values
  ('DEMO-A', 'Proyecto Demo A (ficticio)', 'Cliente ficticio'),
  ('DEMO-B', 'Proyecto Demo B (ficticio)', 'Cliente ficticio');
select pruebas.guardar('pa', (select id from public.proyectos where codigo = 'DEMO-A'));
select pruebas.guardar('pb', (select id from public.proyectos where codigo = 'DEMO-B'));

insert into public.proyecto_miembros
  (proyecto_id, usuario_id, rol, ver_costos, compras_urgentes, ajustes, aprobar_requisiciones, exportar)
values
  (pruebas.v('pa'), pruebas.v('compras'),   'compras',   true,  false, false, true,  true),
  (pruebas.v('pa'), pruebas.v('gerente'),   'gerente',   true,  true,  true,  false, true),
  (pruebas.v('pa'), pruebas.v('bodeguero'), 'bodeguero', false, true,  true,  false, false),
  (pruebas.v('pa'), pruebas.v('residente'), 'residente', true,  true,  true,  false, true),
  (pruebas.v('pa'), pruebas.v('tecnico'),   'tecnico',   false, true,  false, false, false),
  (pruebas.v('pa'), pruebas.v('lectura'),   'lectura',   false, false, false, false, false),
  (pruebas.v('pb'), pruebas.v('externo'),   'tecnico',   false, false, false, false, false);
update public.proyectos set encargado_bodega_id = pruebas.v('bodeguero') where id = pruebas.v('pa');
insert into public.presupuestos values (pruebas.v('pa'), 5000);

insert into public.materiales (codigo, descripcion, categoria, unidad_base, stock_minimo) values
  ('CAB-THHN-12', 'Cable THHN #12 negro (ficticio)', 'Cables', 'm', 100),
  ('BRK-1P-20',   'Breaker 1P 20 A (ficticio)',      'Protecciones', 'u', 20),
  ('CAJ-OCT-4',   'Caja octogonal 4" (ficticio)',    'Cajas', 'u', 0);
select pruebas.guardar('thhn', (select id from public.materiales where codigo = 'CAB-THHN-12'));
select pruebas.guardar('brk',  (select id from public.materiales where codigo = 'BRK-1P-20'));
select pruebas.guardar('caja', (select id from public.materiales where codigo = 'CAJ-OCT-4'));
insert into public.material_unidades values
  (pruebas.v('thhn'), 'rollo', 100), (pruebas.v('brk'), 'caja', 6), (pruebas.v('caja'), 'caja', 100);
insert into public.proveedores (nombre, tipo) values ('Proveedor Ejemplo S.A. (ficticio)', 'empresa');
select pruebas.guardar('prov', (select id from public.proveedores limit 1));

-- La validación del encargado rechaza a quien no es bodeguero ni residente.
select pruebas.falla('encargado debe ser de bodega',
  format('update public.proyectos set encargado_bodega_id = %L where id = %L', pruebas.v('tecnico'), pruebas.v('pa')),
  'encargado de bodega');

-- Restricción: solo Compras puede tener el permiso de aprobar requisiciones.
select pruebas.falla('aprobar requisiciones solo para compras',
  format('update public.proyecto_miembros set aprobar_requisiciones = true where usuario_id = %L', pruebas.v('gerente')),
  'aprobar_solo_compras');

-- Carga inicial con costos (el admin ve costos): 3 rollos a USD 55 y 10 breakers a USD 8.
select pruebas.guardar('carga', public.registrar_carga_inicial(pruebas.v('pa'), jsonb_build_array(
  jsonb_build_object('material_id', pruebas.v('thhn'), 'cantidad', 3, 'unidad', 'rollo', 'costo_unitario', 55),
  jsonb_build_object('material_id', pruebas.v('brk'), 'cantidad', 10, 'unidad', 'u', 'costo_unitario', 8))));
select pruebas.ok('carga inicial: 300 m de cable',
  (select cantidad from public.saldos where proyecto_id = pruebas.v('pa') and material_id = pruebas.v('thhn')) = 300);
select pruebas.ok('carga inicial: costo promedio 0.55 USD/m',
  (select costo_promedio from public.saldos_costo where proyecto_id = pruebas.v('pa') and material_id = pruebas.v('thhn')) = 0.55);
reset role;

-- ---------------------------------------------------------------------------
-- Visibilidad (RLS)
-- ---------------------------------------------------------------------------
select pruebas.usuario('externo');
set role authenticated;
select pruebas.ok('externo no ve el proyecto A', not exists (select 1 from public.proyectos where id = pruebas.v('pa')));
select pruebas.ok('externo no ve saldos de A', not exists (select 1 from public.saldos where proyecto_id = pruebas.v('pa')));
select pruebas.ok('externo no ve movimientos de A', not exists (select 1 from public.movimientos where proyecto_id = pruebas.v('pa')));
select pruebas.falla('externo no registra salidas en A',
  format('select public.registrar_salida(%L, %L::jsonb, %L, null, %L)', pruebas.v('pa'),
         jsonb_build_array(jsonb_build_object('material_id', pruebas.v('thhn'), 'cantidad', 1, 'unidad', 'm')),
         'prueba', 'Alguien'),
  'No tienes acceso');
reset role;

select pruebas.usuario('tecnico');
set role authenticated;
select pruebas.ok('técnico ve el proyecto A', exists (select 1 from public.proyectos where id = pruebas.v('pa')));
select pruebas.ok('técnico ve cantidades', exists (select 1 from public.v_existencias where proyecto_id = pruebas.v('pa')));
select pruebas.ok('técnico NO ve costos', not exists (select 1 from public.saldos_costo where proyecto_id = pruebas.v('pa')));
select pruebas.ok('técnico NO ve presupuesto', not exists (select 1 from public.presupuestos));
select pruebas.ok('técnico NO ve vista de costos', not exists (select 1 from public.v_costos_proyecto));
select pruebas.ok('técnico NO ve precios de lista', not exists (select 1 from public.material_proveedores));
select pruebas.ok('técnico NO ve bitácora', not exists (select 1 from public.bitacora));
select pruebas.falla('técnico no registra salidas',
  format('select public.registrar_salida(%L, %L::jsonb, %L, null, %L)', pruebas.v('pa'),
         jsonb_build_array(jsonb_build_object('material_id', pruebas.v('thhn'), 'cantidad', 1, 'unidad', 'm')),
         'prueba', 'Alguien'),
  'Solo el bodeguero');
select pruebas.falla('técnico no se asigna permisos',
  format('insert into public.proyecto_miembros (proyecto_id, usuario_id, rol) values (%L, %L, %L)',
         pruebas.v('pb'), pruebas.v('tecnico'), 'gerente'),
  'row-level security');
select pruebas.falla('técnico no se hace administrador',
  format('update public.perfiles set es_admin = true where id = %L', pruebas.v('tecnico')),
  'permission denied');
select pruebas.falla('técnico no crea requisiciones',
  format('insert into public.requisiciones (proyecto_id, titulo) values (%L, %L)', pruebas.v('pa'), 'x'),
  'row-level security');
select pruebas.falla('nadie escribe saldos directo',
  format('update public.saldos set cantidad = 9999 where proyecto_id = %L', pruebas.v('pa')),
  'permission denied');
reset role;

-- ---------------------------------------------------------------------------
-- Salidas y stock no negativo
-- ---------------------------------------------------------------------------
select pruebas.usuario('bodeguero');
set role authenticated;
select pruebas.guardar('salida1', public.registrar_salida(
  pruebas.v('pa'),
  jsonb_build_array(jsonb_build_object('material_id', pruebas.v('thhn'), 'cantidad', 150, 'unidad', 'm')),
  'Circuitos de alumbrado', null, 'Técnico de campo (sin usuario)', 'Nivel 2 · Local 14 · Circuito A-12'));
select pruebas.ok('salida: quedan 150 m',
  (select cantidad from public.saldos where proyecto_id = pruebas.v('pa') and material_id = pruebas.v('thhn')) = 150);
select pruebas.falla('salida mayor al stock se rechaza',
  format('select public.registrar_salida(%L, %L::jsonb, %L, null, %L)', pruebas.v('pa'),
         jsonb_build_array(jsonb_build_object('material_id', pruebas.v('thhn'), 'cantidad', 2, 'unidad', 'rollo')),
         'prueba', 'Alguien'),
  'Stock insuficiente');
select pruebas.ok('stock intacto tras el rechazo',
  (select cantidad from public.saldos where proyecto_id = pruebas.v('pa') and material_id = pruebas.v('thhn')) = 150);
select pruebas.falla('salida sin quien retira se rechaza',
  format('select public.registrar_salida(%L, %L::jsonb, %L)', pruebas.v('pa'),
         jsonb_build_array(jsonb_build_object('material_id', pruebas.v('thhn'), 'cantidad', 1, 'unidad', 'm')),
         'prueba'),
  'salida_completa');
select pruebas.falla('unidad no configurada se rechaza',
  format('select public.registrar_salida(%L, %L::jsonb, %L, null, %L)', pruebas.v('pa'),
         jsonb_build_array(jsonb_build_object('material_id', pruebas.v('thhn'), 'cantidad', 1, 'unidad', 'caja')),
         'prueba', 'Alguien'),
  'no está configurada');
select pruebas.falla('movimientos no se editan',
  format('update public.movimientos set destino = %L where id = %L', 'otro', pruebas.v('salida1')),
  'permission denied');
reset role;
select pruebas.falla('ni el dueño de la base edita movimientos',
  format('delete from public.movimientos where id = %L', pruebas.v('salida1')),
  'no se pueden modificar');

-- ---------------------------------------------------------------------------
-- Requisición completa: borrador → enviada → aprobada → comprada → recibida
-- ---------------------------------------------------------------------------
select pruebas.usuario('residente');
set role authenticated;
insert into public.requisiciones (proyecto_id, titulo) values (pruebas.v('pa'), 'Cable para nivel 3');
select pruebas.guardar('req', (select id from public.requisiciones where titulo = 'Cable para nivel 3'));
insert into public.requisicion_lineas (requisicion_id, material_id, cantidad, unidad)
values (pruebas.v('req'), pruebas.v('thhn'), 2, 'rollo');
select pruebas.guardar('reqlin', (select id from public.requisicion_lineas where requisicion_id = pruebas.v('req')));
select pruebas.ok('línea: cantidad base calculada (200 m)',
  (select cantidad_base from public.requisicion_lineas where id = pruebas.v('reqlin')) = 200);
select public.enviar_requisicion(pruebas.v('req'));
update public.requisiciones set titulo = 'cambiado' where id = pruebas.v('req');
select pruebas.ok('enviada ya no se edita', (select titulo from public.requisiciones where id = pruebas.v('req')) = 'Cable para nivel 3');
select pruebas.falla('el residente no aprueba',
  format('select public.decidir_requisicion(%L, true)', pruebas.v('req')), 'Solo el área de compras');
reset role;

select pruebas.usuario('gerente');
set role authenticated;
select pruebas.falla('el gerente no aprueba requisiciones',
  format('select public.decidir_requisicion(%L, true)', pruebas.v('req')), 'Solo el área de compras');
reset role;

select pruebas.usuario('admin');
set role authenticated;
select pruebas.falla('el admin tampoco aprueba (solo Compras)',
  format('select public.decidir_requisicion(%L, true)', pruebas.v('req')), 'Solo el área de compras');
reset role;

select pruebas.usuario('compras');
set role authenticated;
select public.decidir_requisicion(pruebas.v('req'), true);
select public.marcar_requisicion_comprada(pruebas.v('req'), 'OC-0001', pruebas.v('prov'),
  jsonb_build_array(jsonb_build_object('linea_id', pruebas.v('reqlin'), 'cantidad_comprada', 2, 'precio_unitario', 60)));
select pruebas.ok('requisición comprada', (select estado from public.requisiciones where id = pruebas.v('req')) = 'comprada');
select pruebas.ok('compras ve el precio negociado (0.60/m)',
  (select precio_unitario_base from public.requisicion_precios where linea_id = pruebas.v('reqlin')) = 0.6);
reset role;

select pruebas.usuario('bodeguero');
set role authenticated;
select pruebas.ok('bodeguero sin "ver costos" no ve el precio',
  not exists (select 1 from public.requisicion_precios));
select pruebas.falla('entrada sin foto se rechaza',
  format('select public.registrar_entrada(%L, %L, %L, %L, null, %L::jsonb)', pruebas.v('pa'), pruebas.v('prov'),
         'ccf', 'CCF-0001', jsonb_build_array(jsonb_build_object('material_id', pruebas.v('thhn'), 'cantidad', 1, 'unidad', 'rollo'))),
  'Falta la foto');
-- Llega 1 de 2 rollos: no coincide con la OC → revisión del gerente.
select pruebas.guardar('ent1', public.registrar_entrada(
  pruebas.v('pa'), pruebas.v('prov'), 'ccf', 'CCF-0001', pruebas.v('pa')::text || '/2026/ccf-0001.jpg',
  jsonb_build_array(jsonb_build_object('material_id', pruebas.v('thhn'), 'cantidad', 1, 'unidad', 'rollo',
                                       'requisicion_linea_id', pruebas.v('reqlin'))),
  pruebas.v('req')));
select pruebas.ok('entrada parcial marcada para revisión', (select requiere_revision from public.movimientos where id = pruebas.v('ent1')));
select pruebas.ok('requisición sigue comprada', (select estado from public.requisiciones where id = pruebas.v('req')) = 'comprada');
select pruebas.guardar('ent2', public.registrar_entrada(
  pruebas.v('pa'), pruebas.v('prov'), 'ccf', 'CCF-0002', pruebas.v('pa')::text || '/2026/ccf-0002.jpg',
  jsonb_build_array(jsonb_build_object('material_id', pruebas.v('thhn'), 'cantidad', 100, 'unidad', 'm',
                                       'requisicion_linea_id', pruebas.v('reqlin'))),
  pruebas.v('req')));
select pruebas.ok('entrada que completa la OC no pide revisión', not (select requiere_revision from public.movimientos where id = pruebas.v('ent2')));
select pruebas.ok('requisición recibida', (select estado from public.requisiciones where id = pruebas.v('req')) = 'recibida');
select pruebas.ok('stock: 150 + 200 = 350 m',
  (select cantidad from public.saldos where proyecto_id = pruebas.v('pa') and material_id = pruebas.v('thhn')) = 350);
reset role;

-- Quién crea requisiciones: residente, gerente, bodeguero y admin; compras y lectura no.
select pruebas.usuario('gerente');
set role authenticated;
insert into public.requisiciones (proyecto_id, titulo) values (pruebas.v('pa'), 'Req del gerente');
select pruebas.ok('el gerente crea requisiciones', exists (select 1 from public.requisiciones where titulo = 'Req del gerente'));
reset role;
select pruebas.usuario('bodeguero');
set role authenticated;
insert into public.requisiciones (proyecto_id, titulo) values (pruebas.v('pa'), 'Req del bodeguero');
select pruebas.guardar('reqbod', (select id from public.requisiciones where titulo = 'Req del bodeguero'));
insert into public.requisicion_lineas (requisicion_id, material_id, cantidad, unidad)
values (pruebas.v('reqbod'), pruebas.v('thhn'), 1, 'rollo');
select public.enviar_requisicion(pruebas.v('reqbod'));
select pruebas.ok('el bodeguero crea y envía requisiciones',
  (select estado from public.requisiciones where id = pruebas.v('reqbod')) = 'enviada');
select pruebas.falla('el bodeguero no envía la requisición de otro',
  format('select public.enviar_requisicion(%L)', (select id from public.requisiciones where titulo = 'Req del gerente')),
  'Solo quien creó');
reset role;
select pruebas.usuario('admin');
set role authenticated;
insert into public.requisiciones (proyecto_id, titulo) values (pruebas.v('pa'), 'Req del admin');
select pruebas.ok('el admin crea requisiciones', exists (select 1 from public.requisiciones where titulo = 'Req del admin'));
reset role;
select pruebas.usuario('compras');
set role authenticated;
select pruebas.falla('compras no crea requisiciones',
  format('insert into public.requisiciones (proyecto_id, titulo) values (%L, %L)', pruebas.v('pa'), 'x'),
  'row-level security');
reset role;
select pruebas.usuario('lectura');
set role authenticated;
select pruebas.falla('lectura no crea requisiciones',
  format('insert into public.requisiciones (proyecto_id, titulo) values (%L, %L)', pruebas.v('pa'), 'x'),
  'row-level security');
reset role;

-- ---------------------------------------------------------------------------
-- Catálogo editable desde la app
-- ---------------------------------------------------------------------------
select pruebas.usuario('bodeguero');
set role authenticated;
insert into public.materiales (codigo, descripcion, categoria, unidad_base)
values ('  TUB-EMT-12  ', '  Tubo EMT 1/2" (ficticio) ', '  ', 'm');
select pruebas.guardar('emt', (select id from public.materiales where codigo = 'TUB-EMT-12'));
select pruebas.ok('bodega crea material (código y texto sin espacios, categoría General)',
  (select descripcion = 'Tubo EMT 1/2" (ficticio)' and categoria = 'General' from public.materiales where id = pruebas.v('emt')));
insert into public.material_unidades (material_id, unidad, factor) values (pruebas.v('emt'), 'rollo', 3);
select pruebas.ok('bodega define la presentación de compra', exists (select 1 from public.material_unidades where material_id = pruebas.v('emt')));
select pruebas.falla('la unidad alterna no puede ser la base',
  format('insert into public.material_unidades (material_id, unidad, factor) values (%L, %L, 1)', pruebas.v('emt'), 'm'),
  'ya es la unidad base');
update public.materiales set descripcion = 'Cambiado por bodega' where id = pruebas.v('emt');
select pruebas.ok('bodega no edita materiales', (select descripcion from public.materiales where id = pruebas.v('emt')) = 'Tubo EMT 1/2" (ficticio)');
select pruebas.falla('bodega no administra unidades',
  $$insert into public.unidades values ('kg', 'kilogramo', 'peso')$$, 'row-level security');
reset role;
select pruebas.usuario('lectura');
set role authenticated;
select pruebas.falla('lectura no crea materiales',
  $$insert into public.materiales (codigo, descripcion, unidad_base) values ('X-1', 'x', 'u')$$, 'row-level security');
select pruebas.falla('lectura no crea proveedores',
  $$insert into public.proveedores (nombre) values ('Proveedor de lectura')$$, 'row-level security');
reset role;
select pruebas.usuario('compras');
set role authenticated;
update public.materiales set descripcion = 'Tubo EMT 1/2" pared delgada (ficticio)', stock_minimo = 30 where id = pruebas.v('emt');
select pruebas.ok('compras edita materiales', (select stock_minimo from public.materiales where id = pruebas.v('emt')) = 30);
update public.materiales set unidad_base = 'u' where id = pruebas.v('emt');
select pruebas.ok('sin movimientos sí cambia la unidad base', (select unidad_base from public.materiales where id = pruebas.v('emt')) = 'u');
select pruebas.falla('con movimientos no cambia la unidad base',
  format('update public.materiales set unidad_base = %L where id = %L', 'u', pruebas.v('thhn')), 'ya tiene movimientos');
select pruebas.falla('con existencia no se desactiva',
  format('update public.materiales set activo = false where id = %L', pruebas.v('thhn')), 'todavía hay existencia');
update public.materiales set activo = false where id = pruebas.v('emt');
select pruebas.ok('sin existencia sí se desactiva', not (select activo from public.materiales where id = pruebas.v('emt')));
update public.materiales set activo = true where id = pruebas.v('emt');
insert into public.proveedores (nombre, tipo, nit, correo) values ('  Distribuidora Ficticia  ', 'empresa', '  ', ' Ventas@Ficticia.test ');
select pruebas.ok('proveedor sin espacios, NIT vacío como nulo y correo en minúsculas',
  (select nit is null and correo = 'ventas@ficticia.test' from public.proveedores where nombre = 'Distribuidora Ficticia'));
select pruebas.falla('no se repite un proveedor (sin importar mayúsculas)',
  $$insert into public.proveedores (nombre) values ('distribuidora ficticia')$$, 'duplicate key');
insert into public.material_proveedores (material_id, proveedor_id, sku, precio_lista, unidad)
values (pruebas.v('emt'), (select id from public.proveedores where nombre = 'Distribuidora Ficticia'), 'EMT-12-F', 2.5, 'u');
select pruebas.ok('compras registra SKU y precio de lista', exists (select 1 from public.material_proveedores where sku = 'EMT-12-F'));
reset role;
select pruebas.usuario('admin');
set role authenticated;
insert into public.unidades values ('kg', 'kilogramo', 'peso');
update public.unidades set nombre = 'kilogramos' where codigo = 'kg';
select pruebas.ok('el admin agrega y renombra unidades', (select nombre from public.unidades where codigo = 'kg') = 'kilogramos');
select pruebas.falla('el código de una unidad no se cambia',
  $$update public.unidades set codigo = 'kilo' where codigo = 'kg'$$, 'permission denied');
reset role;

-- ---------------------------------------------------------------------------
-- Carga inicial desde Excel (proyecto C, para no mover los números del A)
-- ---------------------------------------------------------------------------
select pruebas.usuario('admin');
set role authenticated;
insert into public.proyectos (codigo, nombre, cliente) values ('DEMO-C', 'Proyecto Demo C (ficticio)', 'Cliente ficticio');
select pruebas.guardar('pc', (select id from public.proyectos where codigo = 'DEMO-C'));
insert into public.proyecto_miembros (proyecto_id, usuario_id, rol, ver_costos) values
  (pruebas.v('pc'), pruebas.v('bodeguero'), 'bodeguero', false),
  (pruebas.v('pc'), pruebas.v('residente'), 'residente', true),
  (pruebas.v('pc'), pruebas.v('compras'),   'compras',   true),
  (pruebas.v('pc'), pruebas.v('tecnico'),   'tecnico',   false);
reset role;

select pruebas.usuario('residente');
set role authenticated;
select pruebas.guardar('cargaxl', public.cargar_inventario_inicial(pruebas.v('pc'),
  jsonb_build_array(jsonb_build_object('fila', 4, 'codigo', ' TUB-PVC-34F ', 'descripcion', 'Tubo PVC 3/4" (ficticio)', 'categoria', null, 'unidad_base', 'u')),
  jsonb_build_array(
    jsonb_build_object('fila', 2, 'codigo', 'cab-thhn-12', 'cantidad', 2, 'unidad', 'rollo', 'costo_unitario', 60),
    jsonb_build_object('fila', 3, 'codigo', 'BRK-1P-20', 'cantidad', 12, 'unidad', '', 'costo_unitario', null),
    jsonb_build_object('fila', 4, 'codigo', 'TUB-PVC-34F', 'cantidad', 40, 'unidad', 'u', 'costo_unitario', 1.25)),
  'Archivo: inventario-ficticio.xlsx'));
select pruebas.ok('excel: crea el material nuevo (código sin espacios, categoría General)',
  (select categoria = 'General' and unidad_base = 'u' from public.materiales where codigo = 'TUB-PVC-34F'));
select pruebas.ok('excel: un solo movimiento de carga inicial con 3 líneas',
  (select tipo = 'carga_inicial' and notas = 'Archivo: inventario-ficticio.xlsx' from public.movimientos where id = pruebas.v('cargaxl'))
  and (select count(*) from public.movimiento_lineas where movimiento_id = pruebas.v('cargaxl')) = 3);
select pruebas.ok('excel: el código no distingue mayúsculas y la unidad alterna convierte (2 rollos = 200 m)',
  (select cantidad from public.saldos where proyecto_id = pruebas.v('pc') and material_id = pruebas.v('thhn')) = 200);
select pruebas.ok('excel: unidad vacía = unidad base (12 breakers)',
  (select cantidad from public.saldos where proyecto_id = pruebas.v('pc') and material_id = pruebas.v('brk')) = 12);
select pruebas.ok('excel: con «ver costos» toma el costo (60 por rollo = 0.60/m)',
  (select costo_promedio from public.saldos_costo where proyecto_id = pruebas.v('pc') and material_id = pruebas.v('thhn')) = 0.6);
select pruebas.falla('excel: el error dice la fila y no deja el material nuevo a medias',
  format('select public.cargar_inventario_inicial(%L, %L::jsonb, %L::jsonb)', pruebas.v('pc'),
    '[{"fila": 7, "codigo": "NUEVO-F1", "descripcion": "Nuevo (ficticio)", "unidad_base": "u"}]',
    '[{"fila": 7, "codigo": "NUEVO-F1", "cantidad": 1}, {"fila": 8, "codigo": "NO-EXISTE", "cantidad": 1}]'),
  'Fila 8: el código NO-EXISTE no está en el catálogo');
select pruebas.ok('excel: tras el error no queda el material nuevo', not exists (select 1 from public.materiales where codigo = 'NUEVO-F1'));
select pruebas.falla('excel: un material nuevo no repite un código del catálogo',
  format('select public.cargar_inventario_inicial(%L, %L::jsonb, %L::jsonb)', pruebas.v('pc'),
    '[{"fila": 2, "codigo": "brk-1p-20", "descripcion": "Otro breaker", "unidad_base": "u"}]',
    '[{"fila": 2, "codigo": "BRK-1P-20", "cantidad": 1}]'),
  'ya existe en el catálogo');
select pruebas.falla('excel: código repetido en el archivo',
  format('select public.cargar_inventario_inicial(%L, null, %L::jsonb)', pruebas.v('pc'),
    '[{"fila": 2, "codigo": "BRK-1P-20", "cantidad": 1}, {"fila": 3, "codigo": "brk-1p-20", "cantidad": 2}]'),
  'Fila 3: el código brk-1p-20 está repetido');
select pruebas.falla('excel: unidad que el material no tiene',
  format('select public.cargar_inventario_inicial(%L, null, %L::jsonb)', pruebas.v('pc'),
    '[{"fila": 5, "codigo": "BRK-1P-20", "cantidad": 1, "unidad": "rollo"}]'),
  'Fila 5: la unidad «rollo» no está configurada');
select pruebas.falla('excel: cantidad en cero',
  format('select public.cargar_inventario_inicial(%L, null, %L::jsonb)', pruebas.v('pc'),
    '[{"fila": 6, "codigo": "BRK-1P-20", "cantidad": 0}]'),
  'mayor que cero');
select pruebas.falla('excel: unidad base que no existe',
  format('select public.cargar_inventario_inicial(%L, %L::jsonb, %L::jsonb)', pruebas.v('pc'),
    '[{"fila": 9, "codigo": "NUEVO-F2", "descripcion": "Nuevo (ficticio)", "unidad_base": "galon"}]',
    '[{"fila": 9, "codigo": "NUEVO-F2", "cantidad": 1}]'),
  'Fila 9: la unidad base «galon» no existe');
select pruebas.falla('excel: hasta 1000 líneas por carga',
  format('select public.registrar_carga_inicial(%L, %L::jsonb)', pruebas.v('pc'),
    (select jsonb_agg(jsonb_build_object('material_id', pruebas.v('brk'), 'cantidad', 1, 'unidad', 'u')) from generate_series(1, 1001))),
  'Máximo 1000');
reset role;

select pruebas.usuario('bodeguero');
set role authenticated;
select public.cargar_inventario_inicial(pruebas.v('pc'), null,
  '[{"fila": 2, "codigo": "CAJ-OCT-4", "cantidad": 1, "unidad": "caja", "costo_unitario": 30}]'::jsonb);
reset role;
-- (el costo se revisa como dueño de la base: el bodeguero sin «ver costos» no lo ve)
select pruebas.ok('excel: el bodeguero carga (1 caja = 100 u) y sin «ver costos» el costo queda estimado',
  (select s.cantidad = 100 and c.costo_estimado
   from public.saldos s
   join public.movimiento_lineas l on l.proyecto_id = s.proyecto_id and l.material_id = s.material_id
   join public.movimiento_lineas_costo c on c.linea_id = l.id
   where s.proyecto_id = pruebas.v('pc') and s.material_id = pruebas.v('caja')));
select pruebas.usuario('compras');
set role authenticated;
select pruebas.falla('excel: compras no hace la carga inicial',
  format('select public.cargar_inventario_inicial(%L, null, %L::jsonb)', pruebas.v('pc'), '[{"codigo": "BRK-1P-20", "cantidad": 1}]'),
  'No tienes permiso');
reset role;
select pruebas.usuario('tecnico');
set role authenticated;
select pruebas.falla('excel: el técnico no hace la carga inicial',
  format('select public.cargar_inventario_inicial(%L, null, %L::jsonb)', pruebas.v('pc'), '[{"codigo": "BRK-1P-20", "cantidad": 1}]'),
  'No tienes permiso');
reset role;

select pruebas.usuario('gerente');
set role authenticated;
select pruebas.ok('gerente ve costo de la OC en la entrada (0.60/m)',
  (select costo_unitario_base from public.v_kardex k join public.v_kardex_costo c using (linea_id)
   where k.movimiento_id = pruebas.v('ent1')) = 0.6);
select public.revisar_entrada(pruebas.v('ent1'), 'El proveedor entregará el resto la próxima semana');
select pruebas.ok('entrada revisada', exists (select 1 from public.revisiones_entrada where movimiento_id = pruebas.v('ent1')));
reset role;

-- ---------------------------------------------------------------------------
-- Compra urgente: la registra quien compró, la confirma bodega
-- ---------------------------------------------------------------------------
select pruebas.usuario('tecnico');
set role authenticated;
select pruebas.guardar('cu', public.registrar_compra_urgente(
  pruebas.v('pa'), 'Faltaron breakers para tablero TD-2', 47.50, pruebas.v('pa')::text || '/2026/ticket-1.jpg',
  jsonb_build_array(jsonb_build_object('material_id', pruebas.v('brk'), 'cantidad', 5, 'unidad', 'u', 'costo_unitario', 9.5)),
  null, 'Ferretería ficticia'));
select pruebas.ok('compra urgente pendiente no suma stock',
  (select cantidad from public.saldos where proyecto_id = pruebas.v('pa') and material_id = pruebas.v('brk')) = 10);
select pruebas.falla('quien compró no la confirma',
  format('select public.decidir_compra_urgente(%L, true)', pruebas.v('cu')), 'Solo el bodeguero');
reset role;

select pruebas.usuario('bodeguero');
set role authenticated;
select pruebas.ok('bodega ve el detalle de la compra', exists (select 1 from public.compra_urgente_lineas where compra_id = pruebas.v('cu')));
select public.decidir_compra_urgente(pruebas.v('cu'), true, 'Recibido en bodega');
select pruebas.ok('compra confirmada', (select estado from public.compras_urgentes where id = pruebas.v('cu')) = 'confirmada');
select pruebas.ok('compra confirmada suma stock (15 breakers)',
  (select cantidad from public.saldos where proyecto_id = pruebas.v('pa') and material_id = pruebas.v('brk')) = 15);
select pruebas.falla('no se confirma dos veces',
  format('select public.decidir_compra_urgente(%L, true)', pruebas.v('cu')), 'ya fue decidida');

-- Ajuste por merma y entrada sin OC (bodeguero sin "ver costos" → costo estimado).
select public.registrar_ajuste(pruebas.v('pa'),
  jsonb_build_array(jsonb_build_object('material_id', pruebas.v('brk'), 'cantidad', -1, 'unidad', 'u')),
  'Merma: breaker dañado en instalación');
select pruebas.falla('ajuste sin motivo se rechaza',
  format('select public.registrar_ajuste(%L, %L::jsonb, %L)', pruebas.v('pa'),
         jsonb_build_array(jsonb_build_object('material_id', pruebas.v('brk'), 'cantidad', 1, 'unidad', 'u')), ''),
  'motivo_obligatorio');
select pruebas.guardar('ent3', public.registrar_entrada(
  pruebas.v('pa'), pruebas.v('prov'), 'factura', 'F-0099', pruebas.v('pa')::text || '/2026/f-0099.jpg',
  jsonb_build_array(jsonb_build_object('material_id', pruebas.v('caja'), 'cantidad', 2, 'unidad', 'caja', 'costo_unitario', 999))));
reset role;

select pruebas.usuario('compras');
set role authenticated;
select pruebas.ok('entrada sin costo queda como estimada (ignora el costo de quien no ve costos)',
  (select c.costo_estimado and c.costo_unitario_base = 0 from public.v_kardex k join public.v_kardex_costo c using (linea_id)
   where k.movimiento_id = pruebas.v('ent3')));
select public.valorizar_linea(
  (select linea_id from public.v_kardex where movimiento_id = pruebas.v('ent3')), 35, 'Precio según factura F-0099');
select pruebas.ok('valorización: 200 cajas a 0.35 = USD 70 en existencia',
  (select valor from public.saldos_costo where proyecto_id = pruebas.v('pa') and material_id = pruebas.v('caja')) = 70);
reset role;

-- ---------------------------------------------------------------------------
-- Reversión de un movimiento
-- ---------------------------------------------------------------------------
select pruebas.usuario('residente');
set role authenticated;
select pruebas.guardar('rev', public.revertir_movimiento(pruebas.v('salida1'), 'Se registró en el proyecto equivocado'));
select pruebas.ok('reversión devuelve los 150 m (500 m)',
  (select cantidad from public.saldos where proyecto_id = pruebas.v('pa') and material_id = pruebas.v('thhn')) = 500);
select pruebas.falla('no se revierte dos veces',
  format('select public.revertir_movimiento(%L, %L)', pruebas.v('salida1'), 'otra vez'), 'ya fue revertido');
select pruebas.falla('una reversión no se revierte',
  format('select public.revertir_movimiento(%L, %L)', pruebas.v('rev'), 'x'), 'no se revierte');
reset role;

-- ---------------------------------------------------------------------------
-- Costos por proyecto
-- ---------------------------------------------------------------------------
select pruebas.usuario('gerente');
set role authenticated;
-- Recibido: 165 (carga cable) + 80 (carga breakers) + 120 (OC 200 m a 0.60) + 47.50 (urgente) + 70 (cajas) = 482.50
select pruebas.ok('costos: recibido USD 482.50',
  (select recibido_usd from public.v_costos_proyecto where proyecto_id = pruebas.v('pa')) = 482.50,
  (select recibido_usd::text from public.v_costos_proyecto where proyecto_id = pruebas.v('pa')));
select pruebas.ok('costos: la salida revertida no cuenta como consumo',
  (select consumido_usd from public.v_costos_proyecto where proyecto_id = pruebas.v('pa')) = 0,
  (select consumido_usd::text from public.v_costos_proyecto where proyecto_id = pruebas.v('pa')));
select pruebas.ok('costos: existencia = recibido − consumido − trasladado + ajustes',
  (select abs(existencia_usd - (recibido_usd - consumido_usd - trasladado_usd + ajustes_usd)) < 0.05
   from public.v_costos_proyecto where proyecto_id = pruebas.v('pa')),
  (select row_to_json(c)::text from public.v_costos_proyecto c where proyecto_id = pruebas.v('pa')));
select pruebas.ok('costos: consumo vs presupuesto disponible',
  (select presupuesto_usd = 5000 from public.v_costos_proyecto where proyecto_id = pruebas.v('pa')));
reset role;

-- Consumo real para el reporte: 120 m salen a obra.
select pruebas.usuario('bodeguero');
set role authenticated;
select public.registrar_salida(pruebas.v('pa'),
  jsonb_build_array(jsonb_build_object('material_id', pruebas.v('thhn'), 'cantidad', 120, 'unidad', 'm')),
  'Acometida tablero TD-2', pruebas.v('tecnico'));
reset role;
select pruebas.usuario('gerente');
set role authenticated;
select pruebas.ok('consumo en cantidades: 120 m',
  (select consumido from public.v_consumo_material where proyecto_id = pruebas.v('pa') and material_id = pruebas.v('thhn')) = 120);
select pruebas.ok('consumo valorizado al promedio',
  (select consumido_usd > 0 from public.v_costos_material where proyecto_id = pruebas.v('pa') and material_id = pruebas.v('thhn')));
reset role;

-- ---------------------------------------------------------------------------
-- Herramientas
-- ---------------------------------------------------------------------------
select pruebas.usuario('bodeguero');
set role authenticated;
insert into public.herramientas (codigo, nombre, marca, serie, proyecto_id)
values ('HER-0001', 'Taladro percutor (ficticio)', 'Marca X', 'SN-0001', pruebas.v('pa'));
select pruebas.guardar('her', (select id from public.herramientas where codigo = 'HER-0001'));
select public.prestar_herramienta(pruebas.v('her'), pruebas.v('tecnico'), null, current_date + 3);
select pruebas.ok('herramienta prestada', (select estado from public.v_herramientas where id = pruebas.v('her')) = 'prestada');
select pruebas.falla('no se presta dos veces',
  format('select public.prestar_herramienta(%L, null, %L)', pruebas.v('her'), 'Otro'), 'no está disponible');
select pruebas.falla('devolución dañada exige descripción',
  format('select public.devolver_herramienta(%L, %L)', pruebas.v('her'), 'danada'), 'Describe el daño');
select public.devolver_herramienta(pruebas.v('her'), 'buena');
select pruebas.ok('herramienta disponible otra vez', (select estado from public.herramientas where id = pruebas.v('her')) = 'disponible');
select pruebas.ok('historial de préstamo completo',
  (select devuelto_en is not null and condicion = 'buena' from public.v_prestamos where herramienta_id = pruebas.v('her')));

-- Ficha, código sugerido, daño, mantenimiento y traslado (en el proyecto C, para no frenar el archivado del A).
insert into public.herramientas (codigo, nombre, marca, proyecto_id)
values ('  her-0002 ', '  Esmeril angular (ficticio) ', '  ', pruebas.v('pc'));
select pruebas.guardar('her2', (select id from public.herramientas where codigo = 'HER-0002'));
select pruebas.ok('ficha: código en mayúsculas sin espacios y marca vacía como nula',
  (select nombre = 'Esmeril angular (ficticio)' and marca is null from public.herramientas where id = pruebas.v('her2')));
select pruebas.ok('código sugerido: HER-0003', public.siguiente_codigo_herramienta() = 'HER-0003');
select pruebas.falla('no se repite un código aunque cambien las mayúsculas',
  format('insert into public.herramientas (codigo, nombre, proyecto_id) values (%L, %L, %L)', 'her-0001', 'Otra', pruebas.v('pc')),
  'duplicate key');
select pruebas.falla('la herramienta necesita nombre',
  format('insert into public.herramientas (codigo, nombre, proyecto_id) values (%L, %L, %L)', 'HER-0009', '  ', pruebas.v('pc')),
  'Escribe el nombre');
select public.prestar_herramienta(pruebas.v('her2'), null, 'Persona sin usuario (ficticia)');
select public.devolver_herramienta(pruebas.v('her2'), 'danada', 'Disco roto');
select pruebas.ok('devuelta dañada queda «dañada»', (select estado from public.herramientas where id = pruebas.v('her2')) = 'danada');
select pruebas.falla('una herramienta dañada no se presta',
  format('select public.prestar_herramienta(%L, null, %L)', pruebas.v('her2'), 'Otro'), 'no está disponible');
select public.cambiar_herramienta(pruebas.v('her2'), 'mantenimiento', pruebas.v('pc'), 'Enviado a reparar');
select pruebas.ok('historial de cambios con nombre de quien lo hizo',
  (select registrado_por = 'Bodeguero Demo' and de_estado = 'danada' and a_estado = 'mantenimiento'
   from public.v_herramienta_cambios where herramienta_id = pruebas.v('her2')));
select public.cambiar_herramienta(pruebas.v('her2'), 'disponible', null, 'Reparado; queda en la bodega de la empresa');
select pruebas.ok('traslado a la bodega de la empresa',
  (select proyecto_id is null and estado = 'disponible' from public.herramientas where id = pruebas.v('her2')));
reset role;
select pruebas.usuario('tecnico');
set role authenticated;
select pruebas.falla('el técnico no da de alta herramientas',
  format('insert into public.herramientas (codigo, nombre, proyecto_id) values (%L, %L, %L)', 'HER-0010', 'Taladro', pruebas.v('pa')),
  'row-level security');
select pruebas.falla('el técnico no presta herramientas',
  format('select public.prestar_herramienta(%L, null, %L)', pruebas.v('her'), 'Otro'), 'Solo el bodeguero');
reset role;
select pruebas.usuario('lectura');
set role authenticated;
select pruebas.ok('lectura no ve la bodega de la empresa', not exists (select 1 from public.herramientas where id = pruebas.v('her2')));
reset role;
select pruebas.usuario('residente');
set role authenticated;
select pruebas.ok('el residente ve la bodega de la empresa', exists (select 1 from public.v_herramientas where id = pruebas.v('her2')));
reset role;

-- Solicitudes de herramientas: el técnico pide, bodega despacha o rechaza (proyecto C).
select pruebas.usuario('bodeguero');
set role authenticated;
insert into public.herramientas (codigo, nombre, proyecto_id) values ('HER-0003', 'Escalera de tijera (ficticia)', pruebas.v('pc'));
select pruebas.guardar('her3', (select id from public.herramientas where codigo = 'HER-0003'));
reset role;

select pruebas.usuario('tecnico');
set role authenticated;
select pruebas.guardar('sol1', public.solicitar_herramienta(pruebas.v('her3'), current_date + 2, 'Para el tablero del nivel 2'));
select pruebas.ok('el técnico pide una herramienta (queda pendiente)',
  (select estado = 'pendiente' and solicitante = 'Técnico Demo' from public.v_solicitudes_herramienta where id = pruebas.v('sol1')));
select pruebas.falla('no se pide dos veces la misma herramienta',
  format('select public.solicitar_herramienta(%L)', pruebas.v('her3')), 'sigue pendiente');
select pruebas.falla('el técnico no despacha',
  format('select public.despachar_solicitud_herramienta(%L)', pruebas.v('sol1')), 'Solo el bodeguero');
select pruebas.falla('no se pide con fecha pasada',
  format('select public.solicitar_herramienta(%L, %L)', pruebas.v('her'), current_date - 1), 'anterior a hoy');
reset role;

select pruebas.usuario('compras');
set role authenticated;
select pruebas.guardar('sol2', public.solicitar_herramienta(pruebas.v('her3'), null, 'También la necesito'));
select pruebas.falla('solo quien pidió cancela',
  format('select public.cancelar_solicitud_herramienta(%L)', pruebas.v('sol1')), 'Solo quien pidió');
reset role;

select pruebas.usuario('lectura');
set role authenticated;
select pruebas.falla('quien no es del proyecto no pide',
  format('select public.solicitar_herramienta(%L)', pruebas.v('her3')), 'No tienes acceso');
reset role;

select pruebas.usuario('bodeguero');
set role authenticated;
select public.despachar_solicitud_herramienta(pruebas.v('sol1'));
select pruebas.ok('despachar presta a nombre de quien pidió, con su fecha',
  (select estado = 'prestada' and responsable = 'Técnico Demo' and devolver_antes_de = current_date + 2
   from public.v_herramientas where id = pruebas.v('her3')));
select pruebas.ok('la solicitud queda despachada y ligada al préstamo',
  (select estado = 'despachada' and prestamo_id is not null and atendido_por = 'Bodeguero Demo'
   from public.v_solicitudes_herramienta where id = pruebas.v('sol1')));
select pruebas.falla('no se despacha una herramienta ya prestada',
  format('select public.despachar_solicitud_herramienta(%L)', pruebas.v('sol2')), 'no está disponible');
select pruebas.falla('rechazar exige motivo',
  format('select public.rechazar_solicitud_herramienta(%L, %L)', pruebas.v('sol2'), ' '), 'motivo');
select public.rechazar_solicitud_herramienta(pruebas.v('sol2'), 'Ya está prestada; pídela el lunes');
select pruebas.ok('solicitud rechazada con motivo',
  (select estado = 'rechazada' and respuesta like 'Ya está prestada%' from public.solicitudes_herramienta where id = pruebas.v('sol2')));
select pruebas.ok('el resumen de cierre cuenta solicitudes pendientes',
  (select (r ->> 'solicitudes_pendientes')::int = 0 from public.resumen_cierre(pruebas.v('pc')) r));
select public.devolver_herramienta(pruebas.v('her3'), 'buena');
reset role;

select pruebas.usuario('tecnico');
set role authenticated;
select pruebas.guardar('sol3', public.solicitar_herramienta(pruebas.v('her3')));
select public.cancelar_solicitud_herramienta(pruebas.v('sol3'));
select pruebas.ok('quien pidió cancela su solicitud', (select estado from public.solicitudes_herramienta where id = pruebas.v('sol3')) = 'cancelada');
select pruebas.falla('nadie edita una solicitud a mano',
  format('update public.solicitudes_herramienta set estado = %L where id = %L', 'pendiente', pruebas.v('sol3')), 'permission denied');
reset role;

select pruebas.usuario('bodeguero');
set role authenticated;
select pruebas.falla('una solicitud cancelada no se despacha',
  format('select public.despachar_solicitud_herramienta(%L)', pruebas.v('sol3')), 'ya fue atendida');
select public.cambiar_herramienta(pruebas.v('her3'), 'mantenimiento', pruebas.v('pc'), 'Revisión');
reset role;
select pruebas.usuario('tecnico');
set role authenticated;
select pruebas.falla('no se pide una herramienta en mantenimiento',
  format('select public.solicitar_herramienta(%L)', pruebas.v('her3')), 'no está disponible');
reset role;

-- ---------------------------------------------------------------------------
-- Presupuesto por partidas (proyecto C)
-- ---------------------------------------------------------------------------
select pruebas.usuario('admin');
set role authenticated;
insert into public.proyecto_miembros (proyecto_id, usuario_id, rol, ver_costos) values (pruebas.v('pc'), pruebas.v('gerente'), 'gerente', true);
update public.proyecto_miembros set aprobar_requisiciones = true where proyecto_id = pruebas.v('pc') and usuario_id = pruebas.v('compras');
update public.proyecto_miembros set compras_urgentes = true where proyecto_id = pruebas.v('pc') and usuario_id = pruebas.v('tecnico');
reset role;

select pruebas.usuario('gerente');
set role authenticated;
insert into public.partidas (proyecto_id, codigo, nombre) values (pruebas.v('pc'), ' 1 ', '  Iluminación   nivel 1 ');
select pruebas.guardar('parA', (select id from public.partidas where proyecto_id = pruebas.v('pc') and codigo = '1'));
insert into public.partida_montos (partida_id, materiales_usd, mano_obra_usd, indirectos_usd) values (pruebas.v('parA'), 100, 50, 10);
insert into public.partidas (proyecto_id, codigo, nombre) values (pruebas.v('pc'), '2', 'Acometida');
select pruebas.guardar('parB', (select id from public.partidas where proyecto_id = pruebas.v('pc') and codigo = '2'));
insert into public.partida_montos (partida_id, materiales_usd) values (pruebas.v('parB'), 50);
select pruebas.ok('partidas: nombre limpio y código sin espacios',
  (select nombre = 'Iluminación nivel 1' from public.partidas where id = pruebas.v('parA')));
select pruebas.ok('partidas: el presupuesto de materiales del proyecto es la suma (150)',
  (select monto_usd from public.presupuestos where proyecto_id = pruebas.v('pc')) = 150);
select pruebas.falla('partidas: no se repite el nombre en el proyecto',
  format('insert into public.partidas (proyecto_id, nombre) values (%L, %L)', pruebas.v('pc'), 'iluminación nivel 1'), 'duplicate key');
select pruebas.falla('partidas: montos no negativos',
  format('update public.partida_montos set mano_obra_usd = -1 where partida_id = %L', pruebas.v('parB')), 'check constraint');
reset role;

select pruebas.usuario('bodeguero');
set role authenticated;
select pruebas.ok('partidas: bodega ve los nombres pero no los montos (sin «ver costos»)',
  (select count(*) from public.partidas where proyecto_id = pruebas.v('pc')) = 2
  and not exists (select 1 from public.partida_montos where proyecto_id = pruebas.v('pc')));
select pruebas.falla('partidas: bodega no crea partidas',
  format('insert into public.partidas (proyecto_id, nombre) values (%L, %L)', pruebas.v('pc'), 'Otra'), 'row-level security');
select pruebas.falla('partidas: sin «ver costos» no se ve el estado',
  format('select * from public.estado_partidas(%L)', pruebas.v('pc')), 'ver costos');
reset role;

select pruebas.usuario('compras');
set role authenticated;
select pruebas.falla('partidas: Compras no crea partidas',
  format('insert into public.partidas (proyecto_id, nombre) values (%L, %L)', pruebas.v('pc'), 'Otra'), 'row-level security');
reset role;

-- Requisición de la partida A: se compra a 9 por unidad (10 u = 90 comprometido).
select pruebas.usuario('residente');
set role authenticated;
insert into public.requisiciones (proyecto_id, titulo, partida_id) values (pruebas.v('pc'), 'Breakers para tablero (ficticio)', pruebas.v('parA'));
select pruebas.guardar('reqA', (select id from public.requisiciones where titulo = 'Breakers para tablero (ficticio)'));
insert into public.requisicion_lineas (requisicion_id, material_id, cantidad, unidad) values (pruebas.v('reqA'), pruebas.v('brk'), 10, 'u');
select pruebas.guardar('reqAl', (select id from public.requisicion_lineas where requisicion_id = pruebas.v('reqA')));
select public.enviar_requisicion(pruebas.v('reqA'));
reset role;
select pruebas.usuario('compras');
set role authenticated;
select public.decidir_requisicion(pruebas.v('reqA'), true);
select public.marcar_requisicion_comprada(pruebas.v('reqA'), 'OC-PARTIDA-1', pruebas.v('prov'),
  jsonb_build_array(jsonb_build_object('linea_id', pruebas.v('reqAl'), 'precio_unitario', 9)));
select pruebas.ok('partidas: requisición comprada cuenta como comprometido (90)',
  (select comprometido_usd = 90 and ejecutado_usd = 0 and materiales_usd = 100 from public.estado_partidas(pruebas.v('pc')) where partida_id = pruebas.v('parA')));
reset role;

-- Llegan 4 de 10: pasan de comprometido a ejecutado.
select pruebas.usuario('bodeguero');
set role authenticated;
select pruebas.guardar('entA', public.registrar_entrada(pruebas.v('pc'), pruebas.v('prov'), 'factura', 'F-PART-1',
  pruebas.v('pc')::text || '/2026/factura-partida.jpg',
  jsonb_build_array(jsonb_build_object('material_id', pruebas.v('brk'), 'cantidad', 4, 'unidad', 'u', 'requisicion_linea_id', pruebas.v('reqAl'))),
  pruebas.v('reqA'), 'OC-PARTIDA-1'));
reset role;
select pruebas.usuario('compras');
select pruebas.ok('partidas: lo recibido pasa a ejecutado y queda comprometido lo pendiente (6 × 9 = 54)',
  (select e.comprometido_usd = 54
          and e.ejecutado_usd = (select round(sum(c.valor), 2) from public.movimiento_lineas l
                                 join public.movimiento_lineas_costo c on c.linea_id = l.id
                                 where l.movimiento_id = pruebas.v('entA'))
          and e.ejecutado_usd > 0
   from public.estado_partidas(pruebas.v('pc')) e where e.partida_id = pruebas.v('parA')));

-- Compra urgente sin partida (hay dos): aparece como «Sin partida» hasta asignarla.
select pruebas.usuario('tecnico');
set role authenticated;
select pruebas.guardar('cuP', public.registrar_compra_urgente(pruebas.v('pc'), 'Faltó cable para acometida', 25,
  pruebas.v('pc')::text || '/2026/ticket-partida.jpg',
  jsonb_build_array(jsonb_build_object('material_id', pruebas.v('thhn'), 'cantidad', 10, 'unidad', 'm', 'costo_unitario', 2.5)),
  null, 'Ferretería ficticia'));
select pruebas.falla('partidas: el técnico no cambia la partida',
  format('select public.asignar_partida(%L, %L, %L)', 'compra_urgente', pruebas.v('cuP'), pruebas.v('parB')), 'Solo el administrador');
reset role;
select pruebas.usuario('compras');
set role authenticated;
select pruebas.ok('partidas: compra urgente pendiente sin partida cuenta en «Sin partida» (25)',
  (select comprometido_usd = 25 from public.estado_partidas(pruebas.v('pc')) where partida_id is null));
select public.asignar_partida('compra_urgente', pruebas.v('cuP'), pruebas.v('parB'));
select pruebas.ok('partidas: Compras la asigna a la partida B',
  (select comprometido_usd = 25 from public.estado_partidas(pruebas.v('pc')) where partida_id = pruebas.v('parB'))
  and not exists (select 1 from public.estado_partidas(pruebas.v('pc')) where partida_id is null));
select pruebas.falla('partidas: solo entradas y compras urgentes llevan partida',
  format('select public.asignar_partida(%L, %L, %L)', 'movimiento',
         (select id from public.movimientos where proyecto_id = pruebas.v('pc') and tipo = 'carga_inicial' limit 1), pruebas.v('parB')),
  'Solo las entradas');
reset role;

select pruebas.usuario('admin');
set role authenticated;
insert into public.partidas (proyecto_id, nombre) values (pruebas.v('pb'), 'General');
select pruebas.guardar('parPB', (select id from public.partidas where proyecto_id = pruebas.v('pb')));
insert into public.requisiciones (proyecto_id, titulo) values (pruebas.v('pb'), 'Requisición sin partida elegida (ficticia)');
select pruebas.ok('partidas: con una sola partida, lo nuevo queda en ella',
  (select partida_id = pruebas.v('parPB') from public.requisiciones where titulo = 'Requisición sin partida elegida (ficticia)'));
select pruebas.falla('partidas: no se asigna una partida de otro proyecto',
  format('select public.asignar_partida(%L, %L, %L)', 'requisicion', pruebas.v('reqA'), pruebas.v('parPB')), 'no es de este proyecto');
reset role;

select pruebas.usuario('gerente');
set role authenticated;
select pruebas.falla('partidas: no se borra una partida con requisiciones',
  format('delete from public.partidas where id = %L', pruebas.v('parA')), 'No se puede borrar');
update public.partida_montos set materiales_usd = 120 where partida_id = pruebas.v('parA');
select pruebas.ok('partidas: al cambiar un monto se actualiza el presupuesto (170)',
  (select monto_usd from public.presupuestos where proyecto_id = pruebas.v('pc')) = 170);
reset role;

-- ---------------------------------------------------------------------------
-- Archivar proyecto
-- ---------------------------------------------------------------------------
select pruebas.usuario('gerente');
set role authenticated;
select pruebas.ok('resumen de cierre: 3 materiales con existencia y 1 herramienta',
  (select (r ->> 'materiales_con_existencia')::int = 3 and (r ->> 'herramientas_asignadas')::int = 1
          and (r ->> 'compras_pendientes')::int = 0
   from public.resumen_cierre(pruebas.v('pa')) r));
select pruebas.falla('no se archiva con existencia',
  format('select public.archivar_proyecto(%L)', pruebas.v('pa')), 'Quedan 3 materiales');
reset role;

select pruebas.usuario('externo');
set role authenticated;
select pruebas.falla('resumen de cierre: quien no es del proyecto no lo ve',
  format('select public.resumen_cierre(%L)', pruebas.v('pa')), 'No tienes acceso');
reset role;

select pruebas.usuario('bodeguero');
set role authenticated;
select public.registrar_traslado(pruebas.v('pa'),
  (select jsonb_agg(jsonb_build_object('material_id', material_id, 'cantidad', cantidad, 'unidad', unidad_base))
   from public.v_existencias where proyecto_id = pruebas.v('pa') and cantidad > 0),
  'Bodega de la empresa', 'Sobrante al cierre del proyecto');
reset role;

select pruebas.usuario('gerente');
set role authenticated;
select pruebas.falla('no se archiva con herramientas asignadas',
  format('select public.archivar_proyecto(%L)', pruebas.v('pa')), 'herramientas asignadas');
reset role;

select pruebas.usuario('bodeguero');
set role authenticated;
select public.cambiar_herramienta(pruebas.v('her'), 'disponible', null, 'Regresa a la bodega de la empresa');
select pruebas.falla('el bodeguero no archiva',
  format('select public.archivar_proyecto(%L)', pruebas.v('pa')), 'Solo el gerente');
reset role;

select pruebas.usuario('lectura');
set role authenticated;
select pruebas.ok('resumen de cierre: todo listo (también lo ve lectura)',
  (select (r ->> 'materiales_con_existencia')::int = 0 and (r ->> 'herramientas_asignadas')::int = 0
   from public.resumen_cierre(pruebas.v('pa')) r));
reset role;

select pruebas.usuario('gerente');
set role authenticated;
select public.archivar_proyecto(pruebas.v('pa'), 'Obra terminada');
select pruebas.falla('el gerente no reabre',
  format('select public.reabrir_proyecto(%L, %L)', pruebas.v('pa'), 'Quiero reabrir'), 'Solo el administrador');
select pruebas.ok('el gerente ve la nota de cierre en la bitácora',
  exists (select 1 from public.bitacora where accion = 'ARCHIVAR' and proyecto_id = pruebas.v('pa') and motivo = 'Obra terminada'));
select pruebas.ok('proyecto archivado', (select estado from public.proyectos where id = pruebas.v('pa')) = 'archivado');
select pruebas.ok('archivado: el reporte de consumo sigue disponible',
  exists (select 1 from public.v_consumo_material where proyecto_id = pruebas.v('pa')));
select pruebas.ok('archivado: costos cuadran (existencia 0)',
  (select existencia_usd = 0 and trasladado_usd > 0 from public.v_costos_proyecto where proyecto_id = pruebas.v('pa')));
reset role;

select pruebas.usuario('bodeguero');
set role authenticated;
select pruebas.falla('archivado: no admite movimientos',
  format('select public.registrar_ajuste(%L, %L::jsonb, %L)', pruebas.v('pa'),
         jsonb_build_array(jsonb_build_object('material_id', pruebas.v('brk'), 'cantidad', 1, 'unidad', 'u')), 'x'),
  'archivado');
reset role;

select pruebas.usuario('admin');
set role authenticated;
select pruebas.falla('reabrir exige motivo',
  format('select public.reabrir_proyecto(%L, %L)', pruebas.v('pa'), ''), 'motivo');
select public.reabrir_proyecto(pruebas.v('pa'), 'Trabajos adicionales del cliente');
select pruebas.ok('proyecto reabierto', (select estado from public.proyectos where id = pruebas.v('pa')) = 'activo');
select pruebas.ok('admin ve la bitácora', exists (select 1 from public.bitacora where accion = 'REABRIR'));

-- ---------------------------------------------------------------------------
-- Usuarios: desactivar al instante y 2FA del administrador
-- ---------------------------------------------------------------------------
select public.admin_actualizar_usuario(pruebas.v('tecnico'), p_activo => false);
select pruebas.falla('el admin no se desactiva a sí mismo',
  format('select public.admin_actualizar_usuario(%L, p_activo => false)', pruebas.v('admin')), 'a ti mismo');
reset role;

select pruebas.usuario('tecnico');
set role authenticated;
select pruebas.ok('usuario desactivado deja de ver proyectos', not exists (select 1 from public.proyectos));
select pruebas.ok('usuario desactivado deja de ver materiales', not exists (select 1 from public.materiales));
reset role;

-- Mi cuenta: cada quien edita su nombre y teléfono (limpios), nada más.
select pruebas.usuario('residente');
set role authenticated;
update public.perfiles set nombre = '  Residente   Demo  ', telefono = '  ' where id = pruebas.v('residente');
select pruebas.ok('mi cuenta: nombre sin espacios de más y teléfono vacío como nulo',
  (select nombre = 'Residente Demo' from public.perfiles where id = pruebas.v('residente'))
  and (select telefono is null from public.contactos(array[pruebas.v('residente')])));
update public.perfiles set telefono = '7000-0000' where id = pruebas.v('residente');
select pruebas.ok('mi cuenta: guarda el teléfono', (select telefono from public.contactos(array[pruebas.v('residente')])) = '7000-0000');
select pruebas.falla('mi cuenta: el nombre no queda vacío',
  format('update public.perfiles set nombre = %L where id = %L', '   ', pruebas.v('residente')), 'Escribe tu nombre');
update public.perfiles set nombre = 'Cambiado por otro' where id = pruebas.v('gerente');
select pruebas.ok('mi cuenta: nadie cambia el nombre de otra persona',
  (select nombre from public.perfiles where id = pruebas.v('gerente')) = 'Gerente Demo');
select pruebas.falla('mi cuenta: nadie cambia su correo desde la base',
  format('update public.perfiles set correo = %L where id = %L', 'otro@demo.test', pruebas.v('residente')), 'permission denied');
select pruebas.ok('mi verificación: sin 2FA',
  (select not (v ->> 'activa')::boolean and v -> 'activa_desde' = 'null'::jsonb from public.mi_verificacion() v));
reset role;

insert into auth.mfa_factors (user_id, status) values (pruebas.v('admin'), 'verified');
select pruebas.usuario('admin');
select set_config('request.jwt.claims', '{}', false);
set role authenticated;
select pruebas.ok('admin con 2FA y sesión sin verificar pierde poderes', not exists (select 1 from public.proyectos));
select pruebas.ok('mi verificación: 2FA activa y sesión sin verificar',
  (select (v ->> 'activa')::boolean and not (v ->> 'sesion_verificada')::boolean from public.mi_verificacion() v));
select set_config('request.jwt.claims', '{"aal":"aal2"}', false);
select pruebas.ok('admin con sesión verificada (aal2) recupera poderes', exists (select 1 from public.proyectos));
select pruebas.ok('mi verificación: sesión verificada',
  (select (v ->> 'sesion_verificada')::boolean and v ->> 'activa_desde' is not null from public.mi_verificacion() v));
reset role;

-- ---------------------------------------------------------------------------
-- Fotos en almacenamiento privado
-- ---------------------------------------------------------------------------
select pruebas.usuario('residente');
set role authenticated;
insert into storage.objects (bucket_id, name) values ('comprobantes', pruebas.v('pa')::text || '/2026/foto-residente.jpg');
select pruebas.ok('residente ve las fotos de su proyecto', (select count(*) from storage.objects) >= 1);
reset role;
select pruebas.usuario('externo');
set role authenticated;
select pruebas.ok('externo no ve fotos de A', not exists (select 1 from storage.objects));
select pruebas.falla('externo no sube fotos a A',
  format('insert into storage.objects (bucket_id, name) values (%L, %L)', 'comprobantes', pruebas.v('pa')::text || '/x.jpg'),
  'row-level security');
reset role;
select pruebas.usuario('lectura');
set role authenticated;
select pruebas.falla('solo lectura no sube fotos',
  format('insert into storage.objects (bucket_id, name) values (%L, %L)', 'comprobantes', pruebas.v('pa')::text || '/y.jpg'),
  'row-level security');
reset role;

-- ---------------------------------------------------------------------------
-- Usuarios y equipos (pantalla de usuarios y Edge Function admin-usuarios)
-- ---------------------------------------------------------------------------
select pruebas.usuario('admin');
set role authenticated;
select set_config('request.jwt.claims', '{}', false);
-- El admin tiene 2FA (prueba anterior): sin sesión verificada, la Edge Function no lo deja pasar.
select pruebas.ok('soy_admin respeta la regla de 2FA', not public.soy_admin());
select set_config('request.jwt.claims', '{"aal":"aal2"}', false);
select pruebas.ok('admin pregunta soy_admin', public.soy_admin());
select pruebas.ok('admin lista usuarios con su estado', (select count(*) from public.admin_listar_usuarios()) = 8);
select pruebas.ok('lista marca invitación pendiente', (select pendiente from public.admin_listar_usuarios() where correo = 'externo@demo.test'));
-- Quien deja de ser de bodega deja de ser encargado.
update public.proyectos set encargado_bodega_id = pruebas.v('bodeguero') where id = pruebas.v('pa');
update public.proyecto_miembros set rol = 'tecnico', ajustes = false where proyecto_id = pruebas.v('pa') and usuario_id = pruebas.v('bodeguero');
select pruebas.ok('cambiar de rol libera al encargado', (select encargado_bodega_id from public.proyectos where id = pruebas.v('pa')) is null);
update public.proyecto_miembros set rol = 'bodeguero', ajustes = true where proyecto_id = pruebas.v('pa') and usuario_id = pruebas.v('bodeguero');
update public.proyectos set encargado_bodega_id = pruebas.v('bodeguero') where id = pruebas.v('pa');
update public.proyecto_miembros set compras_urgentes = true where proyecto_id = pruebas.v('pa') and usuario_id = pruebas.v('bodeguero');
select pruebas.ok('cambiar un permiso no libera al encargado', (select encargado_bodega_id from public.proyectos where id = pruebas.v('pa')) = pruebas.v('bodeguero'));
reset role;
select pruebas.usuario('gerente');
set role authenticated;
select pruebas.ok('gerente no es admin para la Edge Function', not public.soy_admin());
select pruebas.falla('gerente no lista usuarios', 'select * from public.admin_listar_usuarios()', 'Solo el administrador');
select pruebas.falla('gerente no asigna personas',
  format('insert into public.proyecto_miembros (proyecto_id, usuario_id, rol) values (%L, %L, %L)', pruebas.v('pa'), pruebas.v('externo'), 'lectura'),
  'row-level security');
reset role;

-- ---------------------------------------------------------------------------
-- Preguntas y sugerencias (pantalla «Ayuda»)
-- ---------------------------------------------------------------------------
select pruebas.usuario('bodeguero');
set role authenticated;
insert into public.sugerencias (tipo, mensaje) values ('sugerencia', 'Que la salida recuerde el último nivel usado');
select pruebas.ok('cualquier usuario envía una sugerencia',
  (select usuario_id = pruebas.v('bodeguero') and respuesta is null from public.sugerencias where mensaje like 'Que la salida%'));
select pruebas.falla('no se envía a nombre de otro',
  format('insert into public.sugerencias (usuario_id, tipo, mensaje) values (%L, %L, %L)', pruebas.v('tecnico'), 'pregunta', 'Mensaje ajeno'),
  'permission denied');
select pruebas.falla('mensaje demasiado corto', $$insert into public.sugerencias (tipo, mensaje) values ('pregunta', 'hola')$$, 'check');
-- RLS no le deja ver la fila para cambiarla: el update no toca nada.
update public.sugerencias set respuesta = 'Listo' where mensaje like 'Que la salida%';
select pruebas.ok('el autor no se responde solo',
  (select respuesta is null from public.sugerencias where mensaje like 'Que la salida%'));
select pruebas.falla('nadie borra sugerencias', 'delete from public.sugerencias', 'permission denied');
reset role;
select pruebas.usuario('tecnico');
set role authenticated;
select pruebas.ok('cada quien ve solo sus mensajes', (select count(*) from public.sugerencias) = 0);
reset role;
select pruebas.usuario('admin');
select set_config('request.jwt.claims', '{"aal":"aal2"}', false);
set role authenticated;
select pruebas.ok('el admin ve todos los mensajes', (select count(*) from public.sugerencias) = 1);
update public.sugerencias set respuesta = '  Buena idea: queda para la próxima versión.  ' where mensaje like 'Que la salida%';
select pruebas.ok('el admin responde y queda quién y cuándo',
  (select respuesta = 'Buena idea: queda para la próxima versión.' and respondida_por = pruebas.v('admin') and respondida_en is not null
     from public.sugerencias where mensaje like 'Que la salida%'));
select pruebas.falla('el admin no cambia el mensaje original',
  $$update public.sugerencias set mensaje = 'Otro texto' where mensaje like 'Que la salida%'$$, 'permission denied');
reset role;
select pruebas.ok('sin sesión no se lee nada', not has_table_privilege('anon', 'public.sugerencias', 'select'));

-- ---------------------------------------------------------------------------
-- Resultado
-- ---------------------------------------------------------------------------
select count(*) filter (where ok) as aprobadas, count(*) filter (where not ok) as fallidas
from pruebas.resultados;
select n, nombre, detalle from pruebas.resultados where not ok order by n;
