-- Roles nuevos: residente suplente y supervisor (= residente), jefe de bodega (= bodeguero,
-- y aprueba compras urgentes) y auxiliar (= técnico).
-- Usa los proyectos y usuarios ficticios de 10_pruebas_flujos.sql.
\set ON_ERROR_STOP on
begin;

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000a1', 'suplente@demo.test', '{"nombre":"Suplente Demo"}');
select pruebas.guardar('suplente', '00000000-0000-0000-0000-0000000000a1');

insert into public.proyecto_miembros (proyecto_id, usuario_id, rol, compras_urgentes, ajustes)
values (pruebas.v('pa'), pruebas.v('suplente'), 'residente_suplente', true, true);
select pruebas.ok('el suplente puede tener «compras urgentes» y «ajustes»', true);

-- ------------------------------------------------------------------ equivalencia
select pruebas.usuario('suplente');
select pruebas.ok('el suplente cuenta como residente',
  interno.tiene_rol(pruebas.v('pa'), array['residente']::public.rol_proyecto[]));
select pruebas.ok('el suplente no cuenta como bodeguero ni gerente',
  not interno.tiene_rol(pruebas.v('pa'), array['bodeguero', 'gerente']::public.rol_proyecto[]));
select pruebas.ok('el suplente cuenta como residente para el catálogo',
  interno.tiene_rol_en_alguno(array['residente']::public.rol_proyecto[]));
select pruebas.ok('el suplente solo lo es en su obra',
  not interno.tiene_rol(pruebas.v('pb'), array['residente']::public.rol_proyecto[]));

-- ------------------------------------------------------------------ en la práctica
select pruebas.usuario('suplente');
set role authenticated;
select pruebas.ok('el suplente ve su obra', exists (select 1 from public.proyectos where id = pruebas.v('pa')));
select pruebas.ok('el suplente no ve otras obras', not exists (select 1 from public.proyectos where id = pruebas.v('pb')));
select pruebas.guardar('cs', public.iniciar_conteo(pruebas.v('pa'), null, 'Conteo del suplente (ficticio)'));
select pruebas.ok('el suplente inicia un conteo, como el residente',
  exists (select 1 from public.conteos where id = pruebas.v('cs') and estado = 'en_curso'));
select public.cancelar_conteo(pruebas.v('cs'), 'Prueba del suplente (ficticio)');
reset role;

select pruebas.usuario('gerente');
set role authenticated;
select pruebas.falla('el gerente (Supervisor general) sigue sin hacer conteos',
  format('select public.iniciar_conteo(%L)', pruebas.v('pa')), 'bodeguero o el residente');
reset role;

-- ------------------------------------------------------------------ reglas de la base
select pruebas.falla('un técnico sigue sin poder tener «ajustes»',
  format('insert into public.proyecto_miembros (proyecto_id, usuario_id, rol, ajustes) values (%L, %L, %L, true)',
         pruebas.v('pb'), pruebas.v('suplente'), 'tecnico'),
  'ajustes_solo_bodega');
update public.proyectos set encargado_bodega_id = pruebas.v('suplente') where id = pruebas.v('pa');
select pruebas.ok('el suplente puede ser el encargado de bodega',
  (select encargado_bodega_id from public.proyectos where id = pruebas.v('pa')) = pruebas.v('suplente'));
update public.proyecto_miembros set rol = 'tecnico', ajustes = false
where proyecto_id = pruebas.v('pa') and usuario_id = pruebas.v('suplente');
select pruebas.ok('si el suplente cambia a un rol sin bodega, deja de ser encargado',
  (select encargado_bodega_id from public.proyectos where id = pruebas.v('pa')) is null);
select pruebas.ok('la ayuda interna no se llama desde la app',
  not has_function_privilege('authenticated', 'interno.rol_equivalente(public.rol_proyecto, public.rol_proyecto[])', 'execute'));

-- ------------------------------------------------------------------ jefe de bodega
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000a2', 'jefe.bodega@demo.test', '{"nombre":"Jefe de Bodega Demo"}');
select pruebas.guardar('jefe', '00000000-0000-0000-0000-0000000000a2');
insert into public.proyecto_miembros (proyecto_id, usuario_id, rol, compras_urgentes, ajustes)
values (pruebas.v('pa'), pruebas.v('jefe'), 'jefe_bodega', true, true);
select pruebas.ok('el jefe de bodega puede tener «ajustes»', true);

select pruebas.usuario('jefe');
select pruebas.ok('el jefe de bodega cuenta como bodeguero',
  interno.tiene_rol(pruebas.v('pa'), array['bodeguero']::public.rol_proyecto[]));
select pruebas.ok('el jefe de bodega no cuenta como gerente ni residente',
  not interno.tiene_rol(pruebas.v('pa'), array['gerente', 'residente']::public.rol_proyecto[]));

select pruebas.usuario('suplente');  -- ahora técnico en esta obra, con compras urgentes
set role authenticated;
select pruebas.guardar('cuj', public.registrar_compra_urgente(
  pruebas.v('pa'), 'Faltaron breakers (ficticio)', 9.50, pruebas.v('pa')::text || '/2026/ticket-jefe.jpg',
  jsonb_build_array(jsonb_build_object('material_id', pruebas.v('brk'), 'cantidad', 1, 'unidad', 'u', 'costo_unitario', 9.5)),
  null, 'Ferretería ficticia'));
reset role;
select pruebas.usuario('jefe');
set role authenticated;
select public.decidir_compra_urgente(pruebas.v('cuj'), true, 'Aprobada por el jefe de bodega (ficticio)');
select pruebas.ok('el jefe de bodega aprueba la compra urgente (no solo la confirma)',
  (select estado from public.compras_urgentes where id = pruebas.v('cuj')) = 'aprobada');
select pruebas.guardar('cj', public.iniciar_conteo(pruebas.v('pa'), null, 'Conteo del jefe (ficticio)'));
select pruebas.ok('el jefe de bodega inicia conteos, como el bodeguero',
  exists (select 1 from public.conteos where id = pruebas.v('cj')));
select public.cancelar_conteo(pruebas.v('cj'), 'Prueba del jefe (ficticio)');
reset role;

update public.proyectos set encargado_bodega_id = pruebas.v('jefe') where id = pruebas.v('pa');
select pruebas.ok('el jefe de bodega puede ser el encargado de bodega',
  (select encargado_bodega_id from public.proyectos where id = pruebas.v('pa')) = pruebas.v('jefe'));

-- ------------------------------------------------------------------ supervisor y auxiliar
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000a3', 'supervisor@demo.test', '{"nombre":"Supervisor Demo"}'),
  ('00000000-0000-0000-0000-0000000000a4', 'auxiliar@demo.test', '{"nombre":"Auxiliar Demo"}');
select pruebas.guardar('superv', '00000000-0000-0000-0000-0000000000a3');
select pruebas.guardar('aux', '00000000-0000-0000-0000-0000000000a4');
insert into public.proyecto_miembros (proyecto_id, usuario_id, rol, compras_urgentes, ajustes)
values (pruebas.v('pa'), pruebas.v('superv'), 'supervisor', true, true);
insert into public.proyecto_miembros (proyecto_id, usuario_id, rol, compras_urgentes)
values (pruebas.v('pa'), pruebas.v('aux'), 'auxiliar', true);
select pruebas.ok('el supervisor puede tener «ajustes» y el auxiliar «compras urgentes»', true);
select pruebas.falla('el auxiliar no puede tener «ajustes» (como el técnico)',
  format('update public.proyecto_miembros set ajustes = true where proyecto_id = %L and usuario_id = %L', pruebas.v('pa'), pruebas.v('aux')),
  'ajustes_solo_bodega');

select pruebas.usuario('superv');
select pruebas.ok('el supervisor cuenta como residente',
  interno.tiene_rol(pruebas.v('pa'), array['residente']::public.rol_proyecto[]));
select pruebas.ok('el supervisor no cuenta como gerente (Supervisor general)',
  not interno.tiene_rol(pruebas.v('pa'), array['gerente']::public.rol_proyecto[]));
set role authenticated;
select pruebas.guardar('csv', public.iniciar_conteo(pruebas.v('pa'), null, 'Conteo del supervisor (ficticio)'));
select pruebas.ok('el supervisor inicia conteos, como el residente', exists (select 1 from public.conteos where id = pruebas.v('csv')));
select public.cancelar_conteo(pruebas.v('csv'), 'Prueba del supervisor (ficticio)');
reset role;

select pruebas.usuario('aux');
select pruebas.ok('el auxiliar cuenta como técnico',
  interno.tiene_rol(pruebas.v('pa'), array['tecnico']::public.rol_proyecto[]));
select pruebas.ok('el auxiliar no cuenta como bodeguero ni residente',
  not interno.tiene_rol(pruebas.v('pa'), array['bodeguero', 'residente']::public.rol_proyecto[]));
set role authenticated;
select pruebas.falla('el auxiliar no hace conteos (como el técnico)',
  format('select public.iniciar_conteo(%L)', pruebas.v('pa')), 'bodeguero o el residente');
reset role;
select pruebas.falla('el auxiliar no puede ser encargado de bodega',
  format('update public.proyectos set encargado_bodega_id = %L where id = %L', pruebas.v('aux'), pruebas.v('pa')), 'encargado de bodega');

select count(*) filter (where ok) as aprobadas, count(*) filter (where not ok) as fallidas from pruebas.resultados;
select nombre, detalle from pruebas.resultados where not ok order by n;
do $$
declare
  v_fallas text;
begin
  select string_agg(nombre || ': ' || coalesce(detalle, 'resultado inesperado'), E'\n' order by n)
  into v_fallas from pruebas.resultados where not ok;
  if v_fallas is not null then raise exception E'Fallaron pruebas de los roles nuevos:\n%', v_fallas; end if;
end;
$$;
rollback;
