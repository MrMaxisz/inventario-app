-- Datos ficticios. El proyecto y sus movimientos se revierten al terminar.
begin;

select pruebas.usuario('admin');
select set_config('request.jwt.claims', '{"aal":"aal2"}', false);
set role authenticated;
insert into public.proyectos (codigo, nombre, cliente)
values ('DEMO-PF', 'Presupuesto por frente (ficticio)', 'la empresa');
select pruebas.guardar('proy_frentes', id) from public.proyectos where codigo = 'DEMO-PF';

insert into public.proyecto_miembros (proyecto_id, usuario_id, rol, ver_costos, aprobar_requisiciones, ajustes, compras_urgentes)
values
  (pruebas.v('proy_frentes'), pruebas.v('gerente'), 'gerente', true, false, true, false),
  (pruebas.v('proy_frentes'), pruebas.v('compras'), 'compras', true, true, false, false),
  (pruebas.v('proy_frentes'), pruebas.v('residente'), 'residente', true, false, false, true),
  (pruebas.v('proy_frentes'), pruebas.v('bodeguero'), 'bodeguero', false, false, false, false);
reset role;

select pruebas.usuario('residente');
set role authenticated;
with nuevos as (
  insert into public.frentes (proyecto_id, nombre, orden)
  values (pruebas.v('proy_frentes'), 'Nivel 1', 1), (pruebas.v('proy_frentes'), 'Nivel 2', 2)
  returning id, orden
)
select pruebas.guardar('pres_frente_' || orden, id) from nuevos;
reset role;

select pruebas.usuario('gerente');
set role authenticated;
insert into public.frente_montos (frente_id, proyecto_id, materiales_usd)
values (pruebas.v('pres_frente_1'), pruebas.v('proy_frentes'), 950);
insert into public.frente_montos (frente_id, proyecto_id, materiales_usd)
values (pruebas.v('pres_frente_1'), pruebas.v('proy_frentes'), 1000)
on conflict (frente_id) do update
set frente_id = excluded.frente_id, proyecto_id = excluded.proyecto_id, materiales_usd = excluded.materiales_usd;

select pruebas.ok('gerencia con costos lee el monto y quién lo actualizó',
  (select materiales_usd = 1000 and actualizado_por = pruebas.v('gerente')
   from public.frente_montos where frente_id = pruebas.v('pres_frente_1')));
select pruebas.ok('la asignación se audita',
  exists (select 1 from public.bitacora where tabla = 'frente_montos' and accion = 'UPDATE'
          and proyecto_id = pruebas.v('proy_frentes') and despues ->> 'materiales_usd' = '1000.00'));
select pruebas.falla('la asignación rechaza un proyecto distinto al del frente',
  format('insert into public.frente_montos (frente_id, proyecto_id, materiales_usd) values (%L, %L, 100)',
         pruebas.v('pres_frente_2'), pruebas.v('pa')), 'El frente no es de este proyecto');
select pruebas.falla('no se cambia el proyecto de un monto ya guardado',
  format('update public.frente_montos set proyecto_id = %L where frente_id = %L',
         pruebas.v('pa'), pruebas.v('pres_frente_1')), 'El frente no es de este proyecto');
select pruebas.falla('una asignación negativa se rechaza',
  format('update public.frente_montos set materiales_usd = -1 where frente_id = %L',
         pruebas.v('pres_frente_1')), 'check constraint');
select pruebas.ok('dos frentes en su orden, sin fila Sin frente si no hay montos',
  (select array_agg(e.frente) = array['Nivel 1', 'Nivel 2'] from public.estado_presupuesto_frentes(pruebas.v('proy_frentes')) e));
select pruebas.ok('saldo inicial igual a lo asignado',
  (select asignado_usd = 1000 and saldo_proyectado_usd = 1000
   from public.estado_presupuesto_frentes(pruebas.v('proy_frentes')) where frente_id = pruebas.v('pres_frente_1')));
reset role;

select pruebas.usuario('compras');
set role authenticated;
select pruebas.ok('Compras con costos consulta el presupuesto por frente',
  (select asignado_usd = 1000 from public.estado_presupuesto_frentes(pruebas.v('proy_frentes'))
   where frente_id = pruebas.v('pres_frente_1')));
select pruebas.falla('Compras con costos no asigna montos',
  format('insert into public.frente_montos (frente_id, proyecto_id, materiales_usd) values (%L, %L, 100)',
         pruebas.v('pres_frente_2'), pruebas.v('proy_frentes')), 'row-level security');
reset role;

select pruebas.usuario('residente');
set role authenticated;
select pruebas.ok('residente con costos no lee los montos por frente', not exists (select 1 from public.frente_montos));
select pruebas.falla('residente no obtiene el estado por frente',
  format('select * from public.estado_presupuesto_frentes(%L)', pruebas.v('proy_frentes')), 'No tienes acceso');
reset role;

select pruebas.usuario('bodeguero');
set role authenticated;
select pruebas.ok('bodega no lee los montos por frente', not exists (select 1 from public.frente_montos));
select pruebas.falla('bodega no obtiene el estado por frente',
  format('select * from public.estado_presupuesto_frentes(%L)', pruebas.v('proy_frentes')), 'No tienes acceso');
reset role;

update public.proyecto_miembros set ver_costos = false
where proyecto_id = pruebas.v('proy_frentes') and usuario_id = pruebas.v('gerente');
select pruebas.usuario('gerente');
set role authenticated;
select pruebas.ok('gerencia sin costos no lee los montos ni su bitácora',
  not exists (select 1 from public.frente_montos where proyecto_id = pruebas.v('proy_frentes'))
  and not exists (select 1 from public.bitacora where tabla = 'frente_montos' and proyecto_id = pruebas.v('proy_frentes')));
select pruebas.falla('gerencia sin costos no obtiene el estado por frente',
  format('select * from public.estado_presupuesto_frentes(%L)', pruebas.v('proy_frentes')), 'ver costos');
reset role;
update public.proyecto_miembros set ver_costos = true
where proyecto_id = pruebas.v('proy_frentes') and usuario_id = pruebas.v('gerente');
select pruebas.ok('anon no ejecuta el estado por frente',
  not has_function_privilege('anon', 'public.estado_presupuesto_frentes(uuid)', 'execute'));

select pruebas.usuario('residente');
set role authenticated;
with nueva as (
  insert into public.requisiciones (proyecto_id, titulo)
  values (pruebas.v('proy_frentes'), 'Cable por niveles (ficticio)') returning id
)
select pruebas.guardar('req_pres_frentes', id) from nueva;
with nuevas as (
  insert into public.requisicion_lineas (requisicion_id, material_id, cantidad, unidad, frente_id)
  values (pruebas.v('req_pres_frentes'), pruebas.v('thhn'), 100, 'm', pruebas.v('pres_frente_1')),
         (pruebas.v('req_pres_frentes'), pruebas.v('thhn'), 20, 'm', pruebas.v('pres_frente_2'))
  returning id, frente_id
)
select pruebas.guardar('linea_pres_frente_1', id) from nuevas where frente_id = pruebas.v('pres_frente_1');
select public.enviar_requisicion(pruebas.v('req_pres_frentes'));
reset role;

select pruebas.usuario('compras');
set role authenticated;
select public.decidir_requisicion(pruebas.v('req_pres_frentes'), true);
reset role;
-- Prepara un precio en una requisición aprobada. La app captura precios al registrar la orden.
insert into public.requisicion_precios (linea_id, proyecto_id, precio_unitario_base)
values (pruebas.v('linea_pres_frente_1'), pruebas.v('proy_frentes'), 2);

select pruebas.usuario('gerente');
set role authenticated;
select pruebas.ok('aprobada: 200 por comprar dejan 800 proyectados en Nivel 1',
  (select por_comprar_usd = 200 and comprometido_usd = 0 and ejecutado_usd = 0
          and saldo_proyectado_usd = 800 and lineas_sin_precio = 0
   from public.estado_presupuesto_frentes(pruebas.v('proy_frentes')) where frente_id = pruebas.v('pres_frente_1')));
select pruebas.ok('aprobada: la línea sin precio se cuenta en Nivel 2 sin sumar dólares',
  (select lineas_sin_precio = 1 and por_comprar_usd = 0 and saldo_proyectado_usd = 0
   from public.estado_presupuesto_frentes(pruebas.v('proy_frentes')) where frente_id = pruebas.v('pres_frente_2')));
reset role;

select pruebas.usuario('compras');
set role authenticated;
select public.marcar_requisicion_comprada(pruebas.v('req_pres_frentes'), 'OC-PRES-FRENTE', pruebas.v('prov'));
reset role;
select pruebas.usuario('gerente');
set role authenticated;
select pruebas.ok('comprada: los 200 pasan a comprometido y el saldo sigue en 800',
  (select por_comprar_usd = 0 and comprometido_usd = 200 and ejecutado_usd = 0 and saldo_proyectado_usd = 800
   from public.estado_presupuesto_frentes(pruebas.v('proy_frentes')) where frente_id = pruebas.v('pres_frente_1')));
select pruebas.ok('comprada: Nivel 2 sigue sin precio ni compromiso',
  (select lineas_sin_precio = 1 and comprometido_usd = 0 and saldo_proyectado_usd = 0
   from public.estado_presupuesto_frentes(pruebas.v('proy_frentes')) where frente_id = pruebas.v('pres_frente_2')));
reset role;

select pruebas.usuario('bodeguero');
set role authenticated;
select pruebas.guardar('entrada_pres_frentes', public.registrar_entrada(
  pruebas.v('proy_frentes'), pruebas.v('prov'), 'factura', 'F-PRES-FRENTE',
  pruebas.v('proy_frentes')::text || '/2026/factura-ficticia.jpg',
  jsonb_build_array(jsonb_build_object('material_id', pruebas.v('thhn'), 'cantidad', 40, 'unidad', 'm',
                                     'requisicion_linea_id', pruebas.v('linea_pres_frente_1'))),
  pruebas.v('req_pres_frentes')));
reset role;
select pruebas.usuario('gerente');
set role authenticated;
select pruebas.ok('entrada parcial: 80 ejecutados, 120 comprometidos y 800 proyectados',
  (select ejecutado_usd = 80 and comprometido_usd = 120 and por_comprar_usd = 0
          and consumido_usd = 0 and saldo_proyectado_usd = 800
   from public.estado_presupuesto_frentes(pruebas.v('proy_frentes')) where frente_id = pruebas.v('pres_frente_1')));
reset role;

select pruebas.usuario('bodeguero');
set role authenticated;
select pruebas.guardar('salida_pres_frentes', public.registrar_salida(pruebas.v('proy_frentes'),
  jsonb_build_array(jsonb_build_object('material_id', pruebas.v('thhn'), 'cantidad', 15, 'unidad', 'm')),
  'Instalación ficticia', p_persona_nombre => 'Persona ficticia', p_frente => pruebas.v('pres_frente_1')));
reset role;
select pruebas.usuario('gerente');
set role authenticated;
select pruebas.ok('salida: 30 consumidos y el saldo sigue en 800',
  (select consumido_usd = 30 and saldo_proyectado_usd = 800
   from public.estado_presupuesto_frentes(pruebas.v('proy_frentes')) where frente_id = pruebas.v('pres_frente_1')));
reset role;

select pruebas.usuario('bodeguero');
set role authenticated;
select pruebas.guardar('devolucion_pres_frentes', public.registrar_devolucion(pruebas.v('proy_frentes'),
  jsonb_build_array(jsonb_build_object('material_id', pruebas.v('thhn'), 'cantidad', 5, 'unidad', 'm')),
  'Sobrante ficticio', p_persona_nombre => 'Persona ficticia', p_frente => pruebas.v('pres_frente_1')));
reset role;
select pruebas.usuario('gerente');
set role authenticated;
select pruebas.ok('la devolución reduce el consumo a 20',
  (select consumido_usd = 20 and saldo_proyectado_usd = 800
   from public.estado_presupuesto_frentes(pruebas.v('proy_frentes')) where frente_id = pruebas.v('pres_frente_1')));
select public.revertir_movimiento(pruebas.v('devolucion_pres_frentes'), 'Prueba ficticia');
select public.revertir_movimiento(pruebas.v('salida_pres_frentes'), 'Prueba ficticia');
select pruebas.ok('revertir salida y devolución compensa su consumo',
  (select consumido_usd = 0 and saldo_proyectado_usd = 800
   from public.estado_presupuesto_frentes(pruebas.v('proy_frentes')) where frente_id = pruebas.v('pres_frente_1')));
select public.revertir_movimiento(pruebas.v('entrada_pres_frentes'), 'Prueba ficticia');
select pruebas.ok('revertir la entrada quita los 80 ejecutados y restaura el compromiso de 200',
  (select ejecutado_usd = 0 and comprometido_usd = 200 and saldo_proyectado_usd = 800
   from public.estado_presupuesto_frentes(pruebas.v('proy_frentes')) where frente_id = pruebas.v('pres_frente_1')));
update public.frentes set activo = false where id = pruebas.v('pres_frente_1');
select pruebas.ok('un frente desactivado conserva el monto y el historial',
  (select not activo and asignado_usd = 1000 and comprometido_usd = 200
   from public.estado_presupuesto_frentes(pruebas.v('proy_frentes')) where frente_id = pruebas.v('pres_frente_1')));
reset role;

select pruebas.usuario('residente');
set role authenticated;
select pruebas.guardar('cu_pres_frentes', public.registrar_compra_urgente(pruebas.v('proy_frentes'),
  'Compra ficticia', 25, pruebas.v('proy_frentes')::text || '/2026/ticket-ficticio.jpg',
  jsonb_build_array(jsonb_build_object('material_id', pruebas.v('caja'), 'cantidad', 5, 'unidad', 'u', 'costo_unitario', 5)),
  p_proveedor_texto => 'Ferretería ficticia'));
reset role;
select pruebas.usuario('gerente');
set role authenticated;
select pruebas.ok('la compra urgente pendiente queda comprometida en Sin frente',
  (select frente = 'Sin frente' and ejecutado_usd = 0 and comprometido_usd = 25 and saldo_proyectado_usd = -25
   from public.estado_presupuesto_frentes(pruebas.v('proy_frentes')) where frente_id is null));
select public.decidir_compra_urgente(pruebas.v('cu_pres_frentes'), true);
select pruebas.ok('la compra urgente resuelta queda ejecutada en Sin frente',
  (select ejecutado_usd = 25 and comprometido_usd = 0 and saldo_proyectado_usd = -25
   from public.estado_presupuesto_frentes(pruebas.v('proy_frentes')) where frente_id is null));
reset role;

select pruebas.usuario('bodeguero');
set role authenticated;
select pruebas.guardar('entrada_sin_linea', public.registrar_entrada(
  pruebas.v('proy_frentes'), pruebas.v('prov'), 'factura', 'F-SIN-LINEA',
  pruebas.v('proy_frentes')::text || '/2026/factura-sin-orden-ficticia.jpg',
  jsonb_build_array(jsonb_build_object('material_id', pruebas.v('caja'), 'cantidad', 1, 'unidad', 'u'))));
reset role;
select pruebas.usuario('gerente');
set role authenticated;
select pruebas.ok('la entrada sin línea suma 5 a Sin frente',
  (select ejecutado_usd = 30 and saldo_proyectado_usd = -30
   from public.estado_presupuesto_frentes(pruebas.v('proy_frentes')) where frente_id is null));
select public.revertir_movimiento(pruebas.v('entrada_sin_linea'), 'Prueba ficticia');
select pruebas.ok('la reversión de la entrada sin línea descuenta 5 de Sin frente',
  (select ejecutado_usd = 25 and saldo_proyectado_usd = -25
   from public.estado_presupuesto_frentes(pruebas.v('proy_frentes')) where frente_id is null));
reset role;

-- Una línea aprobada sin precio se estima con el costo promedio del material.
select pruebas.usuario('residente');
set role authenticated;
with nueva as (
  insert into public.requisiciones (proyecto_id, titulo)
  values (pruebas.v('proy_frentes'), 'Cable adicional nivel 2 (ficticio)') returning id
)
select pruebas.guardar('req_pres_estimada', id) from nueva;
insert into public.requisicion_lineas (requisicion_id, material_id, cantidad, unidad, frente_id)
values (pruebas.v('req_pres_estimada'), pruebas.v('thhn'), 10, 'm', pruebas.v('pres_frente_2'));
select public.enviar_requisicion(pruebas.v('req_pres_estimada'));
reset role;

select pruebas.usuario('compras');
set role authenticated;
select public.decidir_requisicion(pruebas.v('req_pres_estimada'), true);
reset role;

select pruebas.usuario('gerente');
set role authenticated;
select pruebas.ok('aprobada sin precio: se estima con el costo promedio y se cuenta como estimada',
  (select e.lineas_estimadas = 1 and e.lineas_sin_precio = 1
          and e.por_comprar_usd = round(10 * sc.costo_promedio, 2) and e.por_comprar_usd > 0
   from public.estado_presupuesto_frentes(pruebas.v('proy_frentes')) e
   join public.saldos_costo sc on sc.proyecto_id = pruebas.v('proy_frentes') and sc.material_id = pruebas.v('thhn')
   where e.frente_id = pruebas.v('pres_frente_2')));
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
