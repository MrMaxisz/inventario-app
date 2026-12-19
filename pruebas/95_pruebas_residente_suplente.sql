-- Residente suplente: los mismos permisos que el residente, en su obra.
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

select count(*) filter (where ok) as aprobadas, count(*) filter (where not ok) as fallidas from pruebas.resultados;
select nombre, detalle from pruebas.resultados where not ok order by n;
do $$
declare
  v_fallas text;
begin
  select string_agg(nombre || ': ' || coalesce(detalle, 'resultado inesperado'), E'\n' order by n)
  into v_fallas from pruebas.resultados where not ok;
  if v_fallas is not null then raise exception E'Fallaron pruebas del residente suplente:\n%', v_fallas; end if;
end;
$$;
rollback;
