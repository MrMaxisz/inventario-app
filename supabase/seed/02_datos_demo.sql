-- =============================================================================
-- DATOS DE DEMOSTRACIÓN · TODO ES FICTICIO
-- Proyectos, proveedores, materiales, cantidades, precios y documentos son
-- inventados para la prueba funcional. No corresponden a datos reales.
--
-- Requisitos: las migraciones aplicadas y los 7 usuarios de demo creados
-- (local: seed/01_usuarios_local.sql; nube: scripts/crear-usuarios-demo.mjs).
-- Se ejecuta como el dueño de la base (postgres). Los movimientos se registran
-- con las mismas funciones que usa la app, "actuando" como cada usuario, para
-- que saldos, costos y bitácora queden coherentes.
-- Al final se reparten las fechas en los últimos meses para que los reportes
-- por fecha se vean reales (solo en este script de demostración).
-- =============================================================================

-- "Hoy" y las fechas se calculan con la hora de El Salvador, no en UTC.
set timezone to 'America/El_Salvador';

-- Utilidades temporales (desaparecen al cerrar la sesión)
create or replace function pg_temp.como(p_correo text) returns uuid language plpgsql as $$
declare v uuid;
begin
  select id into v from auth.users where email = p_correo;
  if v is null then
    raise exception 'Falta el usuario de demostración %. Créalo antes de cargar los datos.', p_correo;
  end if;
  -- aal2: la siembra actúa como si cada sesión estuviera verificada (el admin necesita 2FA para administrar).
  perform set_config('request.jwt.claims', json_build_object('sub', v, 'role', 'authenticated', 'aal', 'aal2')::text, false);
  perform set_config('request.jwt.claim.sub', v::text, false);
  return v;
end $$;
create or replace function pg_temp.usr(p_correo text) returns uuid language sql as
  $$ select id from auth.users where email = p_correo $$;
create or replace function pg_temp.mat(p_codigo text) returns uuid language sql as
  $$ select id from public.materiales where codigo = p_codigo $$;
create or replace function pg_temp.prov(p_nombre text) returns uuid language sql as
  $$ select id from public.proveedores where nombre like p_nombre || '%' $$;
create or replace function pg_temp.proy(p_codigo text) returns uuid language sql as
  $$ select id from public.proyectos where codigo = p_codigo $$;
create or replace function pg_temp.linea(p_material text, p_cantidad numeric, p_unidad text, p_costo numeric default null)
returns jsonb language sql as $$
  select jsonb_strip_nulls(jsonb_build_object(
    'material_id', pg_temp.mat(p_material), 'cantidad', p_cantidad, 'unidad', p_unidad, 'costo_unitario', p_costo))
$$;

select pg_temp.como('admin@demo.test');

-- -----------------------------------------------------------------------------
-- Catálogo
-- -----------------------------------------------------------------------------
insert into public.unidades (codigo, nombre, tipo) values
  ('m', 'metro', 'longitud'),
  ('u', 'unidad', 'conteo'),
  ('rollo', 'rollo', 'longitud'),
  ('carrete', 'carrete', 'longitud'),
  ('tubo', 'tubo', 'longitud'),
  ('caja', 'caja', 'conteo'),
  ('paquete', 'paquete', 'conteo')
on conflict (codigo) do nothing;

insert into public.proveedores (nombre, tipo, nit, contacto, telefono) values
  ('Distribuidora Eléctrica Ejemplo (ficticio)', 'empresa', '0000-000000-000-0', 'Ventas', '0000-0001'),
  ('Suministros Industriales Demo (ficticio)', 'empresa', '0000-000000-000-1', 'Ventas', '0000-0002'),
  ('Iluminación Ejemplo (ficticio)', 'empresa', '0000-000000-000-2', 'Ventas', '0000-0003'),
  ('Ferretería La Demo (ficticio)', 'ferreteria', null, 'Mostrador', '0000-0004');

-- Material: código, descripción, categoría, unidad base, mínimo, unidad alterna, factor, precio de referencia por unidad base
create temp table t_mat (codigo text, descripcion text, categoria text, base text, minimo numeric, alt text, factor numeric, precio numeric);
insert into t_mat values
  ('CAB-THHN-12N', 'Cable THHN #12 AWG negro',          'Cables',       'm', 200, 'rollo', 100,  0.55),
  ('CAB-THHN-12B', 'Cable THHN #12 AWG blanco',         'Cables',       'm', 200, 'rollo', 100,  0.55),
  ('CAB-THHN-12V', 'Cable THHN #12 AWG verde',          'Cables',       'm', 100, 'rollo', 100,  0.55),
  ('CAB-THHN-10N', 'Cable THHN #10 AWG negro',          'Cables',       'm', 100, 'rollo', 100,  0.85),
  ('CAB-THHN-8N',  'Cable THHN #8 AWG negro',           'Cables',       'm',  50, 'rollo', 100,  1.35),
  ('CAB-XHHW-2/0', 'Cable XHHW 2/0 AWG (carrete variable)', 'Cables',   'm',   0, null,   null, 7.20),
  ('CAB-MT-1/0',   'Cable MT XLPE 15 kV 1/0 AWG',       'Media tensión','m',   0, null,   null, 14.50),
  ('CAB-UTP-6',    'Cable UTP categoría 6',             'Cables',       'm',   0, 'caja', 305,  0.45),
  ('TUB-EMT-12',   'Tubería EMT 1/2"',                  'Tubería',      'm',  30, 'tubo', 3.05, 0.95),
  ('TUB-EMT-34',   'Tubería EMT 3/4"',                  'Tubería',      'm',  30, 'tubo', 3.05, 1.25),
  ('TUB-EMT-1',    'Tubería EMT 1"',                    'Tubería',      'm',  15, 'tubo', 3.05, 1.95),
  ('TUB-PVC-34',   'Tubo PVC eléctrico 3/4"',           'Tubería',      'm',  30, 'tubo', 3,    0.60),
  ('ACC-CON-34',   'Conector EMT 3/4"',                 'Accesorios',   'u',  50, 'caja', 50,   0.35),
  ('ACC-UNI-34',   'Unión EMT 3/4"',                    'Accesorios',   'u',  50, 'caja', 50,   0.30),
  ('CAJ-OCT-4',    'Caja octogonal 4"',                 'Cajas',        'u',  50, 'caja', 100,  0.65),
  ('CAJ-REC-4',    'Caja rectangular 4" x 2"',          'Cajas',        'u',  50, 'caja', 100,  0.55),
  ('CAJ-CUA-4',    'Caja cuadrada 4" x 4"',             'Cajas',        'u',  30, 'caja', 50,   0.85),
  ('BRK-1P-15',    'Breaker 1P 15 A',                   'Protecciones', 'u',  10, 'caja', 6,    8.00),
  ('BRK-1P-20',    'Breaker 1P 20 A',                   'Protecciones', 'u',  20, 'caja', 6,    8.00),
  ('BRK-2P-30',    'Breaker 2P 30 A',                   'Protecciones', 'u',   6, 'caja', 6,   19.50),
  ('BRK-2P-50',    'Breaker 2P 50 A',                   'Protecciones', 'u',   4, 'caja', 6,   24.00),
  ('TAB-12E',      'Tablero de 12 espacios',            'Protecciones', 'u',   1, null,   null, 62.00),
  ('FUS-MT-10K',   'Fusible MT tipo K 10 A',            'Media tensión','u',   6, null,   null,  6.50),
  ('PAR-MT-18',    'Pararrayos MT 18 kV',               'Media tensión','u',   3, null,   null, 85.00),
  ('COR-MT-15',    'Cortacircuito MT 15 kV 100 A',      'Media tensión','u',   3, null,   null,120.00),
  ('LUM-LED-2X4',  'Luminaria LED 2x4 40 W',            'Iluminación',  'u',  10, null,   null, 38.00),
  ('LUM-LED-6',    'Lámpara LED empotrable 6"',         'Iluminación',  'u',  10, 'caja', 12,   6.50),
  ('TOM-DOB',      'Tomacorriente doble 120 V',         'Accesorios',   'u',  30, 'caja', 10,   2.10),
  ('INT-SEN',      'Interruptor sencillo',              'Accesorios',   'u',  30, 'caja', 10,   1.80),
  ('CIN-AIS-34',   'Cinta aislante 3/4"',               'Consumibles',  'u',  20, 'paquete', 10, 0.70),
  ('AMA-PLA-8',    'Amarre plástico 8"',                'Consumibles',  'u', 100, 'paquete', 100, 0.03),
  ('CON-RES-AM',   'Conector de resorte amarillo',      'Consumibles',  'u', 100, 'caja', 100,  0.08),
  ('TIE-VAR-58',   'Varilla copperweld 5/8" x 8 pies',  'Puesta a tierra','u', 4, null,   null, 14.00),
  ('TIE-CAB-2',    'Cable de cobre desnudo #2 AWG',     'Puesta a tierra','m',20, null,   null,  4.10);

insert into public.materiales (codigo, descripcion, categoria, unidad_base, stock_minimo)
select codigo, descripcion || ' (ficticio)', categoria, base, minimo from t_mat;
insert into public.material_unidades (material_id, unidad, factor)
select pg_temp.mat(codigo), alt, factor from t_mat where alt is not null;
-- Dos proveedores por material, con SKU y precio de lista de referencia.
insert into public.material_proveedores (material_id, proveedor_id, sku, precio_lista, unidad, fecha_precio)
select pg_temp.mat(t.codigo), pg_temp.prov(p.nombre), p.prefijo || '-' || right(md5(t.codigo || p.prefijo), 5),
       round(t.precio * coalesce(t.factor, 1) * p.ajuste, 2), coalesce(t.alt, t.base), current_date - 20
from t_mat t
cross join (values ('Distribuidora Eléctrica Ejemplo', 'DEE', 1.04), ('Suministros Industriales Demo', 'SID', 0.98)) as p(nombre, prefijo, ajuste);

-- -----------------------------------------------------------------------------
-- Proyectos y equipos
-- -----------------------------------------------------------------------------
insert into public.proyectos (codigo, nombre, cliente, ubicacion, fecha_inicio) values
  ('DEMO-A', 'Edificio de oficinas · Proyecto Demo A', 'Cliente ficticio A', 'Zona ficticia, San Salvador', current_date - 75),
  ('DEMO-B', 'Nave industrial · Proyecto Demo B',      'Cliente ficticio B', 'Zona ficticia, La Libertad',  current_date - 45),
  ('DEMO-C', 'Subestación 23 kV · Proyecto Demo C',    'Cliente ficticio C', 'Zona ficticia, Santa Ana',    current_date - 150);

insert into public.presupuestos (proyecto_id, monto_usd) values
  (pg_temp.proy('DEMO-A'), 25000), (pg_temp.proy('DEMO-B'), 18000), (pg_temp.proy('DEMO-C'), 30000);

-- rol, ver_costos, compras_urgentes, ajustes, aprobar_requisiciones, exportar
insert into public.proyecto_miembros
  (proyecto_id, usuario_id, rol, ver_costos, compras_urgentes, ajustes, aprobar_requisiciones, exportar)
select pg_temp.proy(p), pg_temp.usr(c), r::public.rol_proyecto, vc, cu, aj, ap, ex
from (values
  ('DEMO-A', 'compras@demo.test',   'compras',   true,  false, false, true,  true),
  ('DEMO-A', 'gerente@demo.test',   'gerente',   true,  true,  true,  false, true),
  ('DEMO-A', 'bodega@demo.test',    'bodeguero', false, true,  true,  false, false),
  ('DEMO-A', 'residente@demo.test', 'residente', false, true,  false, false, false),
  ('DEMO-A', 'tecnico@demo.test',   'tecnico',   false, true,  false, false, false),
  ('DEMO-A', 'lectura@demo.test',   'lectura',   false, false, false, false, false),
  -- En el proyecto B no hay bodeguero: el residente hace ese papel.
  ('DEMO-B', 'compras@demo.test',   'compras',   true,  false, false, true,  true),
  ('DEMO-B', 'gerente@demo.test',   'gerente',   true,  true,  true,  false, true),
  ('DEMO-B', 'residente@demo.test', 'residente', false, true,  true,  false, false),
  ('DEMO-B', 'bodega@demo.test',    'lectura',   false, false, false, false, false),  -- otro rol en otro proyecto
  ('DEMO-B', 'tecnico@demo.test',   'tecnico',   false, false, false, false, false),
  ('DEMO-C', 'compras@demo.test',   'compras',   true,  false, false, true,  true),
  ('DEMO-C', 'gerente@demo.test',   'gerente',   true,  true,  true,  false, true),
  ('DEMO-C', 'bodega@demo.test',    'bodeguero', false, true,  true,  false, false),
  ('DEMO-C', 'lectura@demo.test',   'lectura',   false, false, false, false, false)
) as t(p, c, r, vc, cu, aj, ap, ex);

-- La cuenta de Transporte se crea con el seed local.
insert into public.proyecto_miembros (proyecto_id, usuario_id, rol)
select pg_temp.proy('DEMO-A'), u.id, 'transporte'
from public.perfiles u where u.correo = 'transporte@demo.test';

update public.proyectos set encargado_bodega_id = pg_temp.usr('bodega@demo.test')    where codigo in ('DEMO-A', 'DEMO-C');
update public.proyectos set encargado_bodega_id = pg_temp.usr('residente@demo.test') where codigo = 'DEMO-B';

-- -----------------------------------------------------------------------------
-- Movimientos
-- -----------------------------------------------------------------------------
do $$
declare
  a uuid := pg_temp.proy('DEMO-A');
  b uuid := pg_temp.proy('DEMO-B');
  c uuid := pg_temp.proy('DEMO-C');
  p_dee uuid := pg_temp.prov('Distribuidora Eléctrica Ejemplo');
  p_sid uuid := pg_temp.prov('Suministros Industriales Demo');
  p_ilu uuid := pg_temp.prov('Iluminación Ejemplo');
  p_fer uuid := pg_temp.prov('Ferretería La Demo');
  r uuid;
  v_mov uuid;
  v_sal uuid;
  s record;
  i integer;
  v_cant numeric;
  destinos text[] := array['Circuitos de alumbrado', 'Tomacorrientes', 'Acometida de tablero', 'Canalización', 'Cuarto eléctrico', 'Alimentadores', 'Puesta a tierra'];
  lugares text[] := array['Nivel 1 · Local 3', 'Nivel 2 · Local 14', 'Nivel 3 · Pasillo', 'Sótano · Cuarto eléctrico', 'Azotea', 'Nivel 2 · Baños'];
  personas text[] := array['Cuadrilla 1 (ficticia)', 'Cuadrilla 2 (ficticia)', 'Electricista de turno (ficticio)'];
begin
  perform setseed(0.42);

  -- ===== Proyecto C (subestación, se archiva al final) =====
  perform pg_temp.como('admin@demo.test');
  perform public.registrar_carga_inicial(c, jsonb_build_array(
    pg_temp.linea('CAB-MT-1/0', 600, 'm', 14.50), pg_temp.linea('FUS-MT-10K', 12, 'u', 6.50),
    pg_temp.linea('PAR-MT-18', 6, 'u', 85), pg_temp.linea('COR-MT-15', 6, 'u', 120),
    pg_temp.linea('TIE-VAR-58', 16, 'u', 14), pg_temp.linea('TIE-CAB-2', 150, 'm', 4.10),
    pg_temp.linea('CAB-XHHW-2/0', 240, 'm', 7.20), pg_temp.linea('CIN-AIS-34', 4, 'paquete', 7)),
    'Inventario inicial de la obra (ficticio)');
  perform pg_temp.como('bodega@demo.test');
  for i in 1..14 loop
    select sa.material_id, sa.cantidad, m.unidad_base into s
    from public.saldos sa join public.materiales m on m.id = sa.material_id
    where sa.proyecto_id = c and sa.cantidad > 0 order by random() limit 1;
    v_cant := greatest(1, floor(s.cantidad * (0.10 + random() * 0.15)));
    perform public.registrar_salida(c, jsonb_build_array(jsonb_build_object('material_id', s.material_id, 'cantidad', v_cant, 'unidad', s.unidad_base)),
      (array['Montaje de celda', 'Bajada a transformador', 'Malla de tierra', 'Línea de 23 kV'])[1 + floor(random() * 4)::int],
      null, personas[1 + floor(random() * 3)::int], 'Patio de subestación');
  end loop;
  -- Sobrante al cierre: sale como traslado (no cuenta como consumo) y se archiva.
  perform public.registrar_traslado(c,
    (select jsonb_agg(jsonb_build_object('material_id', sa.material_id, 'cantidad', sa.cantidad, 'unidad', m.unidad_base))
     from public.saldos sa join public.materiales m on m.id = sa.material_id where sa.proyecto_id = c and sa.cantidad > 0),
    'Bodega de la empresa', 'Sobrante al cierre del proyecto');
  perform pg_temp.como('gerente@demo.test');
  perform public.archivar_proyecto(c, 'Obra terminada y entregada (ficticio)');

  -- ===== Proyecto A (edificio de oficinas) =====
  perform pg_temp.como('admin@demo.test');
  perform public.registrar_carga_inicial(a, (
    select jsonb_agg(pg_temp.linea(t.codigo, q.cant, t.base, t.precio))
    from t_mat t join (values
      ('CAB-THHN-12N', 900), ('CAB-THHN-12B', 800), ('CAB-THHN-12V', 400), ('CAB-THHN-10N', 500), ('CAB-THHN-8N', 300),
      ('CAB-UTP-6', 610), ('TUB-EMT-12', 240), ('TUB-EMT-34', 300), ('TUB-EMT-1', 90), ('TUB-PVC-34', 120),
      ('ACC-CON-34', 300), ('ACC-UNI-34', 250), ('CAJ-OCT-4', 400), ('CAJ-REC-4', 350), ('CAJ-CUA-4', 120),
      ('BRK-1P-15', 24), ('BRK-1P-20', 36), ('BRK-2P-30', 12), ('BRK-2P-50', 6), ('TAB-12E', 4),
      ('LUM-LED-2X4', 60), ('LUM-LED-6', 96), ('TOM-DOB', 150), ('INT-SEN', 120),
      ('CIN-AIS-34', 80), ('AMA-PLA-8', 1000), ('CON-RES-AM', 800), ('TIE-VAR-58', 6), ('TIE-CAB-2', 60)
    ) as q(codigo, cant) on q.codigo = t.codigo),
    'Inventario inicial de la obra (ficticio)');

  -- Requisición 1: el frente queda completo al recibir sus dos líneas.
  perform pg_temp.como('residente@demo.test');
  insert into public.frentes (proyecto_id, nombre, tipo, orden)
  values (a, 'Nivel 3 (ficticio)', 'nivel', 3);
  insert into public.requisiciones (proyecto_id, titulo, necesaria_para)
  values (a, 'Cable y tubería para nivel 3', current_date - 40) returning id into r;
  insert into public.requisicion_lineas (requisicion_id, material_id, cantidad, unidad, frente_id)
  select r, datos.material, datos.cantidad, datos.unidad, f.id
  from (values (pg_temp.mat('CAB-THHN-12N'), 5, 'rollo'), (pg_temp.mat('TUB-EMT-34'), 40, 'tubo'))
    as datos(material, cantidad, unidad)
  cross join public.frentes f where f.proyecto_id = a and f.nombre = 'Nivel 3 (ficticio)';
  perform public.enviar_requisicion(r);
  perform pg_temp.como('compras@demo.test');
  perform public.decidir_requisicion(r, true);
  perform public.marcar_requisicion_comprada(r, 'OC-2026-0101', p_dee, (
    select jsonb_agg(jsonb_build_object('linea_id', id, 'precio_unitario',
      case when material_id = pg_temp.mat('CAB-THHN-12N') then 54.00 else 3.70 end))
    from public.requisicion_lineas where requisicion_id = r));
  perform pg_temp.como('bodega@demo.test');
  perform public.registrar_entrada(a, p_dee, 'ccf', 'CCF-001245', a::text || '/demo/ccf-001245.jpg', (
    select jsonb_agg(jsonb_build_object('material_id', material_id, 'cantidad', cantidad, 'unidad', unidad, 'requisicion_linea_id', id))
    from public.requisicion_lineas where requisicion_id = r), r);

  -- Salidas a obra (primer bloque).
  for i in 1..18 loop
    select sa.material_id, sa.cantidad, m.unidad_base into s
    from public.saldos sa join public.materiales m on m.id = sa.material_id
    where sa.proyecto_id = a and sa.cantidad > 5 order by random() limit 1;
    v_cant := greatest(1, floor(s.cantidad * (0.04 + random() * 0.10)));
    perform public.registrar_salida(a, jsonb_build_array(jsonb_build_object('material_id', s.material_id, 'cantidad', v_cant, 'unidad', s.unidad_base)),
      destinos[1 + floor(random() * 7)::int],
      case when random() < 0.4 then pg_temp.usr('tecnico@demo.test') end,
      personas[1 + floor(random() * 3)::int], lugares[1 + floor(random() * 6)::int]);
  end loop;

  -- Compra urgente confirmada por bodega.
  perform pg_temp.como('residente@demo.test');
  r := public.registrar_compra_urgente(a, 'Faltaron breakers para el tablero TD-2', 59.85, a::text || '/demo/ticket-0091.jpg',
    jsonb_build_array(pg_temp.linea('BRK-1P-20', 6, 'u', 9.25), pg_temp.linea('CIN-AIS-34', 5, 'u', 0.87)),
    p_fer, null, 'ticket', 'T-0091');
  perform pg_temp.como('bodega@demo.test');
  perform public.decidir_compra_urgente(r, true, 'Recibido en bodega');

  -- Devolución de obra, merma y un error corregido con reversión.
  perform public.registrar_devolucion(a, jsonb_build_array(pg_temp.linea('CAB-THHN-12B', 35, 'm')),
    'Sobrante de circuitos del nivel 1', null, 'Cuadrilla 1 (ficticia)');
  perform public.registrar_ajuste(a, jsonb_build_array(pg_temp.linea('LUM-LED-6', -2, 'u')),
    'Merma: 2 lámparas llegaron quebradas de obra');
  v_sal := public.registrar_salida(a, jsonb_build_array(pg_temp.linea('TAB-12E', 1, 'u')),
    'Tablero TD-3', null, 'Cuadrilla 2 (ficticia)', 'Nivel 3 · Pasillo');
  perform public.revertir_movimiento(v_sal, 'Se registró en el proyecto equivocado: el tablero salió de otra obra');

  -- Requisición 2: comprada y recibida en parte (la entrada queda por revisar).
  perform pg_temp.como('residente@demo.test');
  insert into public.requisiciones (proyecto_id, titulo, necesaria_para)
  values (a, 'Luminarias para oficinas del nivel 2', current_date - 10) returning id into r;
  insert into public.requisicion_lineas (requisicion_id, material_id, cantidad, unidad) values
    (r, pg_temp.mat('LUM-LED-2X4'), 40, 'u'), (r, pg_temp.mat('LUM-LED-6'), 4, 'caja');
  perform public.enviar_requisicion(r);
  perform pg_temp.como('compras@demo.test');
  perform public.decidir_requisicion(r, true);
  perform public.elegir_cotizacion(public.guardar_cotizacion(r,
    jsonb_build_object('proveedor_id', p_ilu, 'transporte', 'recoger', 'credito_dias', 0,
      'entrega_dias', 1, 'costo_transporte_usd', 0),
    (select jsonb_agg(jsonb_build_object('linea_id', id, 'precio_unitario',
      case when material_id = pg_temp.mat('LUM-LED-2X4') then 36.50 else 74.00 end))
     from public.requisicion_lineas where requisicion_id = r)));
  perform public.marcar_requisicion_comprada(r, 'OC-2026-0117', p_ilu);
  update public.material_proveedores
  set descripcion_proveedor = 'Panel rectangular LED 24 × 48 pulgadas (ficticio)'
  where material_id = pg_temp.mat('LUM-LED-2X4') and proveedor_id = p_ilu and sku is null;
  perform pg_temp.como('bodega@demo.test');
  perform public.registrar_entrada(a, p_ilu, 'ccf', 'CCF-000388', a::text || '/demo/ccf-000388.jpg', (
    select jsonb_agg(jsonb_build_object('material_id', material_id,
      'cantidad', case when unidad = 'u' then 25 else cantidad end, 'unidad', unidad, 'requisicion_linea_id', id))
    from public.requisicion_lineas where requisicion_id = r), r);

  -- Entrada sin OC registrada por bodega (sin "ver costos"): queda con costo estimado.
  perform public.registrar_entrada(a, p_sid, 'factura', 'F-55120', a::text || '/demo/f-55120.jpg',
    jsonb_build_array(pg_temp.linea('CAJ-CUA-4', 1, 'caja'), pg_temp.linea('ACC-CON-34', 2, 'caja')));

  -- Salidas a obra (segundo bloque).
  for i in 1..14 loop
    select sa.material_id, sa.cantidad, m.unidad_base into s
    from public.saldos sa join public.materiales m on m.id = sa.material_id
    where sa.proyecto_id = a and sa.cantidad > 5 order by random() limit 1;
    v_cant := greatest(1, floor(s.cantidad * (0.04 + random() * 0.10)));
    perform public.registrar_salida(a, jsonb_build_array(jsonb_build_object('material_id', s.material_id, 'cantidad', v_cant, 'unidad', s.unidad_base)),
      destinos[1 + floor(random() * 7)::int],
      case when random() < 0.4 then pg_temp.usr('tecnico@demo.test') end,
      personas[1 + floor(random() * 3)::int], lugares[1 + floor(random() * 6)::int]);
  end loop;
  -- Dejar un material bajo mínimo para la alerta.
  select cantidad - 6 into v_cant from public.saldos where proyecto_id = a and material_id = pg_temp.mat('BRK-1P-20');
  if v_cant > 0 then
    perform public.registrar_salida(a, jsonb_build_array(pg_temp.linea('BRK-1P-20', v_cant, 'u')),
      'Tableros TD-1 a TD-4', pg_temp.usr('tecnico@demo.test'), null, 'Cuarto eléctrico');
  end if;

  -- Requisición 3: rechazada por Compras.
  perform pg_temp.como('residente@demo.test');
  insert into public.requisiciones (proyecto_id, titulo) values (a, 'Cable UTP adicional') returning id into r;
  insert into public.requisicion_lineas (requisicion_id, material_id, cantidad, unidad) values (r, pg_temp.mat('CAB-UTP-6'), 4, 'caja');
  perform public.enviar_requisicion(r);
  perform pg_temp.como('compras@demo.test');
  perform public.decidir_requisicion(r, false, 'Hay existencia suficiente en el proyecto; usar la del inventario');

  -- Requisición 4: enviada, pendiente de Compras. Requisición 5: borrador.
  perform pg_temp.como('residente@demo.test');
  insert into public.requisiciones (proyecto_id, titulo, necesaria_para) values (a, 'Protecciones para tableros del nivel 4', current_date + 7) returning id into r;
  insert into public.requisicion_lineas (requisicion_id, material_id, cantidad, unidad) values
    (r, pg_temp.mat('BRK-1P-20'), 4, 'caja'), (r, pg_temp.mat('BRK-2P-30'), 1, 'caja');
  perform public.enviar_requisicion(r);
  insert into public.requisiciones (proyecto_id, titulo) values (a, 'Material de puesta a tierra (borrador)') returning id into r;
  insert into public.requisicion_lineas (requisicion_id, material_id, cantidad, unidad) values (r, pg_temp.mat('TIE-VAR-58'), 6, 'u');

  -- Compra urgente pendiente (la registró el técnico; la debe confirmar bodega).
  perform pg_temp.como('tecnico@demo.test');
  perform public.registrar_compra_urgente(a, 'Faltó cinta y amarres para terminar el nivel 2', 18.40, a::text || '/demo/ticket-0107.jpg',
    jsonb_build_array(pg_temp.linea('CIN-AIS-34', 10, 'u', 0.92), pg_temp.linea('AMA-PLA-8', 1, 'paquete', 9.20)),
    p_fer, null, 'ticket', 'T-0107');

  -- ===== Proyecto B (nave industrial, sin bodeguero) =====
  perform pg_temp.como('admin@demo.test');
  perform public.registrar_carga_inicial(b, (
    select jsonb_agg(pg_temp.linea(t.codigo, q.cant, t.base, t.precio))
    from t_mat t join (values
      ('CAB-THHN-10N', 600), ('CAB-THHN-8N', 500), ('CAB-XHHW-2/0', 180), ('TUB-EMT-1', 200), ('TUB-EMT-34', 150),
      ('CAJ-CUA-4', 80), ('BRK-2P-30', 10), ('BRK-2P-50', 8), ('TAB-12E', 3), ('LUM-LED-2X4', 40),
      ('TIE-VAR-58', 10), ('TIE-CAB-2', 120), ('CIN-AIS-34', 40)
    ) as q(codigo, cant) on q.codigo = t.codigo),
    'Inventario inicial de la obra (ficticio)');
  perform pg_temp.como('residente@demo.test');
  for i in 1..10 loop
    select sa.material_id, sa.cantidad, m.unidad_base into s
    from public.saldos sa join public.materiales m on m.id = sa.material_id
    where sa.proyecto_id = b and sa.cantidad > 5 order by random() limit 1;
    v_cant := greatest(1, floor(s.cantidad * (0.05 + random() * 0.12)));
    perform public.registrar_salida(b, jsonb_build_array(jsonb_build_object('material_id', s.material_id, 'cantidad', v_cant, 'unidad', s.unidad_base)),
      (array['Alimentador a motores', 'Iluminación de nave', 'Puesta a tierra', 'Tablero principal'])[1 + floor(random() * 4)::int],
      null, personas[1 + floor(random() * 3)::int], 'Nave · Eje ' || (1 + floor(random() * 8)::int));
  end loop;
  insert into public.requisiciones (proyecto_id, titulo, necesaria_para) values (b, 'Cable para alimentadores de motores', current_date + 4) returning id into r;
  insert into public.requisicion_lineas (requisicion_id, material_id, cantidad, unidad) values (r, pg_temp.mat('CAB-THHN-8N'), 3, 'rollo');
  perform public.enviar_requisicion(r);
  perform pg_temp.como('compras@demo.test');
  perform public.decidir_requisicion(r, true);
end;
$$;

-- -----------------------------------------------------------------------------
-- Fechas creíbles (solo datos de demostración): se reparten los movimientos de
-- cada proyecto en su periodo, conservando el orden en que se registraron.
-- -----------------------------------------------------------------------------
alter table public.movimientos disable trigger inmutable;
alter table public.movimientos disable trigger auditar;
alter table public.compras_urgentes disable trigger auditar;
alter table public.requisiciones disable trigger auditar;
alter table public.proyectos disable trigger auditar;

with periodos(codigo, desde, hasta) as (values
  ('DEMO-C', now() - interval '140 days', now() - interval '40 days'),
  ('DEMO-A', now() - interval '62 days',  now() - interval '1 day'),
  ('DEMO-B', now() - interval '38 days',  now() - interval '2 days')
), orden as (
  select mv.id, pe.desde, pe.hasta,
         row_number() over (partition by mv.proyecto_id order by mv.numero) - 1 as rn,
         count(*) over (partition by mv.proyecto_id) as n
  from public.movimientos mv
  join public.proyectos pr on pr.id = mv.proyecto_id
  join periodos pe on pe.codigo = pr.codigo
), dias as (
  -- Medianoche de El Salvador del día que le toca a cada movimiento.
  select o.id, o.rn, mv.proyecto_id, mv.numero,
         date_trunc('day', o.desde + (o.hasta - o.desde) * (o.rn::numeric / greatest(o.n - 1, 1)),
                    'America/El_Salvador') as dia
  from orden o join public.movimientos mv on mv.id = o.id
), horas as (
  -- Cada día empieza entre las 7:00 y las 12:00, y la hora avanza con el orden de registro.
  select id, dia, rn,
         row_number() over (partition by proyecto_id, dia order by numero) - 1 as k,
         min(rn) over (partition by proyecto_id, dia) as r0
  from dias
)
update public.movimientos mv
set fecha = h.dia + interval '7 hours' + (h.r0 * 5 % 6) * interval '1 hour' + h.k * interval '50 minutes' + (h.rn * 7 % 20) * interval '1 minute'
from horas h
where mv.id = h.id;

-- Horario de trabajo de El Salvador, en orden. Por seguridad, nada queda en el futuro.
update public.movimientos set fecha = least(fecha, now() - interval '30 minutes');

update public.proyectos set archivado_en = now() - interval '38 days' where codigo = 'DEMO-C';
update public.compras_urgentes cu set registrado_en = mv.fecha, fecha_compra = mv.fecha::date
from public.movimientos mv where mv.compra_urgente_id = cu.id;
update public.compras_urgentes
set registrado_en = now() - interval '3 hours',
    fecha_compra = ((now() - interval '3 hours') at time zone 'America/El_Salvador')::date
where estado = 'pendiente';
-- Las requisiciones sin entradas se crean anteayer a las 8:40 y se envían ayer a las 9:15 (hora de El Salvador).
update public.requisiciones rq
set creado_en = coalesce((select min(fecha) - interval '3 days' from public.movimientos where requisicion_id = rq.id),
                         date_trunc('day', now() - interval '2 days', 'America/El_Salvador') + interval '8 hours 40 minutes'),
    enviada_en = case when enviada_en is not null
                      then coalesce((select min(fecha) - interval '2 days' from public.movimientos where requisicion_id = rq.id),
                                    date_trunc('day', now() - interval '1 day', 'America/El_Salvador') + interval '9 hours 15 minutes') end;
update public.requisiciones
set decidido_en = case when decidido_en is not null then least(enviada_en + interval '5 hours', now()) end,
    comprada_en = case when comprada_en is not null then least(enviada_en + interval '1 day', now()) end,
    recibida_en = case when recibida_en is not null
                       then (select max(fecha) from public.movimientos m where m.requisicion_id = requisiciones.id) end;

alter table public.movimientos enable trigger inmutable;
alter table public.movimientos enable trigger auditar;
alter table public.compras_urgentes enable trigger auditar;
alter table public.requisiciones enable trigger auditar;
alter table public.proyectos enable trigger auditar;

-- Expediente de demostración. El seed SQL solo carga las fichas; los PDF se suben por Storage.
select pg_temp.como('residente@demo.test');
insert into public.documentos_proyecto
  (proyecto_id, tipo, nombre, archivo_nombre, ruta, mime, tamano_bytes, periodo, frente_id)
select f.proyecto_id, d.tipo, d.nombre, d.archivo,
  f.proyecto_id::text || '/' || extract(year from current_date)::text || '/' || gen_random_uuid()::text || '.pdf',
  'application/pdf', 1, d.periodo, f.id
from public.frentes f
cross join (values
  ('planilla', 'Planilla semanal (ficticio)', 'planilla-ficticia.pdf', 'Semana 49'),
  ('plano', 'Plano de canalización (ficticio)', 'plano-ficticio.pdf', null)
) d(tipo, nombre, archivo, periodo)
where f.proyecto_id = pg_temp.proy('DEMO-A') and f.nombre = 'Nivel 3 (ficticio)';

do $$
declare
  v_proyecto uuid := pg_temp.proy('DEMO-A');
  v_frente uuid;
  v_resuelto uuid;
  v_descartado uuid;
begin
  select id into v_frente from public.frentes where proyecto_id = v_proyecto and nombre = 'Nivel 3 (ficticio)';
  perform pg_temp.como('gerente@demo.test');
  perform public.guardar_imprevisto(p_proyecto => v_proyecto, p_descripcion => 'Ruta adicional de canalización (ficticio)',
    p_monto => 185, p_frente => v_frente);
  v_resuelto := public.guardar_imprevisto(p_proyecto => v_proyecto, p_descripcion => 'Reposición de lámparas (ficticio)', p_monto => 60);
  v_descartado := public.guardar_imprevisto(p_proyecto => v_proyecto, p_descripcion => 'Conectores adicionales (ficticio)', p_monto => 35);
  perform public.cerrar_imprevisto(v_resuelto, 'resuelto', 'Reposición registrada en las compras (ficticio)');
  perform public.cerrar_imprevisto(v_descartado, 'descartado', 'Se usaron conectores disponibles (ficticio)');
end;
$$;

-- Limpia la identidad simulada de esta sesión.
select set_config('request.jwt.claims', '', false), set_config('request.jwt.claim.sub', '', false);
