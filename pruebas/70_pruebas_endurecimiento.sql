-- Endurecimiento: 2FA obligatoria del admin, invitados, clave de envío y líneas repetidas.
-- Todos los datos de prueba son ficticios.
\set ON_ERROR_STOP on
begin;

-- Para probar limpiar_invitados() con el rol del servidor.
grant usage on schema pruebas to service_role;
grant all on all tables in schema pruebas to service_role;
grant all on all sequences in schema pruebas to service_role;
grant execute on all functions in schema pruebas to service_role;

-- ---------------------------------------------------------------------------
-- 2FA obligatoria para administrar
-- ---------------------------------------------------------------------------
select pruebas.usuario('admin');
select set_config('request.jwt.claims', '{}', false);
set role authenticated;
select pruebas.ok('admin con sesión sin verificar (sin 2FA) no tiene poderes', not interno.es_admin());
select pruebas.falla('admin sin sesión verificada no lista usuarios',
  'select * from public.admin_listar_usuarios()', 'Solo el administrador');
select set_config('request.jwt.claims', '{"aal":"aal2"}', false);
select pruebas.ok('admin con sesión verificada sí administra', interno.es_admin());
reset role;

-- ---------------------------------------------------------------------------
-- Invitado (usuario temporal creado por la Edge Function entrar-invitado)
-- ---------------------------------------------------------------------------
with nuevo as (
  insert into auth.users (email, raw_app_meta_data) values ('invitado-prueba@invitado.invalid', '{"invitado":true}') returning id
)
select pruebas.guardar('invitado', id) from nuevo;
select pruebas.ok('al entrar como invitado se crea su perfil marcado',
  exists (select 1 from public.perfiles where id = pruebas.v('invitado') and es_invitado and nombre = 'Invitado'));
select pruebas.ok('el invitado queda en todos los proyectos como solo lectura con costos',
  (select count(*) from public.proyecto_miembros where usuario_id = pruebas.v('invitado')
     and rol = 'lectura' and ver_costos and exportar and not ajustes and not compras_urgentes)
  = (select count(*) from public.proyectos));

-- Como lo hace Auth: primero crea el usuario y después guarda app_metadata.
with nuevo as (
  insert into auth.users (email) values ('invitado-dos@invitado.invalid') returning id
)
select pruebas.guardar('invitado2', id) from nuevo;
update auth.users set raw_app_meta_data = '{"provider":"email","invitado":true}' where id = pruebas.v('invitado2');
select pruebas.ok('si Auth guarda app_metadata después, igual queda como invitado',
  (select es_invitado from public.perfiles where id = pruebas.v('invitado2'))
  and (select count(*) from public.proyecto_miembros where usuario_id = pruebas.v('invitado2') and rol = 'lectura')
      = (select count(*) from public.proyectos));
update auth.users set raw_app_meta_data = '{"provider":"email"}' where email = 'compras@demo.test';
select pruebas.ok('cambiar app_metadata sin la marca no convierte a nadie en invitado',
  not (select es_invitado from public.perfiles where correo = 'compras@demo.test'));

select pruebas.usuario('invitado');
set role authenticated;
select pruebas.ok('el invitado ve los proyectos', exists (select 1 from public.proyectos where id = pruebas.v('pa')));
select pruebas.ok('el invitado ve costos', interno.puede_ver_costos(pruebas.v('pa')));
select pruebas.ok('el invitado se ve a sí mismo', exists (select 1 from public.perfiles where id = pruebas.v('invitado')));
select pruebas.falla('el invitado no registra salidas',
  format('select public.registrar_salida(%L, %L::jsonb, %L, null, %L)', pruebas.v('pa'),
    jsonb_build_array(jsonb_build_object('material_id', pruebas.v('thhn'), 'cantidad', 1, 'unidad', 'm')),
    'Prueba (ficticio)', 'Persona (ficticio)'), 'Solo el bodeguero');
select pruebas.falla('el invitado no envía sugerencias',
  $q$insert into public.sugerencias (tipo, mensaje) values ('sugerencia', 'Hola (ficticio)')$q$, 'row-level security');
update public.perfiles set nombre = 'Otro nombre' where id = pruebas.v('invitado');
select pruebas.ok('el invitado no cambia su nombre',
  (select nombre from public.perfiles where id = pruebas.v('invitado')) = 'Invitado');
select pruebas.falla('el invitado no lee correos ni teléfonos de la tabla de perfiles',
  'select correo, telefono from public.perfiles limit 1', 'permission denied');
select pruebas.ok('el invitado solo recibe sus propios datos de contacto',
  (select array_agg(id) from public.contactos((select array_agg(id) from public.perfiles))) = array[pruebas.v('invitado')]);
reset role;

select pruebas.usuario('residente');
set role authenticated;
select pruebas.ok('los demás no ven el perfil del invitado',
  not exists (select 1 from public.perfiles where id = pruebas.v('invitado')));
select pruebas.ok('los demás no ven al invitado en el equipo del proyecto',
  not exists (select 1 from public.proyecto_miembros where usuario_id = pruebas.v('invitado')));
select pruebas.ok('un usuario normal ve el contacto de los demás',
  (select count(*) from public.contactos((select array_agg(id) from public.perfiles))) = (select count(*) from public.perfiles)
  and (select count(*) from public.perfiles) > 1);
select pruebas.ok('nadie más recibe el contacto del invitado',
  not exists (select 1 from public.contactos(array[pruebas.v('invitado')])));
select pruebas.falla('tampoco un usuario normal lee correos directo de la tabla',
  'select correo from public.perfiles limit 1', 'permission denied');
reset role;

select pruebas.usuario('admin');
set role authenticated;
select pruebas.ok('la lista de usuarios del admin no incluye invitados',
  not exists (select 1 from public.admin_listar_usuarios() where id = pruebas.v('invitado')));
reset role;

select pruebas.usuario('residente');
set role authenticated;
select pruebas.falla('un usuario normal no puede borrar invitados',
  'select * from public.limpiar_invitados()', 'permission denied');
reset role;
set role service_role;
select pruebas.ok('un invitado reciente no se borra', not exists (select 1 from public.limpiar_invitados()));
reset role;
update public.perfiles set creado_en = now() - interval '25 hours' where id = pruebas.v('invitado');
set role service_role;
select pruebas.ok('el invitado de más de 24 horas se borra',
  pruebas.v('invitado') in (select * from public.limpiar_invitados()));
reset role;
select pruebas.ok('al borrarlo desaparecen su perfil y su acceso a proyectos',
  not exists (select 1 from public.perfiles where id = pruebas.v('invitado'))
  and not exists (select 1 from public.proyecto_miembros where usuario_id = pruebas.v('invitado')));

-- ---------------------------------------------------------------------------
-- Clave de envío y líneas repetidas
-- ---------------------------------------------------------------------------
select pruebas.usuario('bodeguero');
set role authenticated;
select public.registrar_carga_inicial(pruebas.v('pa'), jsonb_build_array(
  jsonb_build_object('material_id', pruebas.v('caja'), 'cantidad', 50, 'unidad', 'u', 'costo_unitario', 1)));

select set_config('request.headers', '{"x-clave-envio":"00000000-0000-4000-8000-000000000070"}', false);
select pruebas.guardar('salida_clave', public.registrar_salida(pruebas.v('pa'),
  jsonb_build_array(jsonb_build_object('material_id', pruebas.v('caja'), 'cantidad', 2, 'unidad', 'u')),
  'Prueba de clave (ficticio)', null, 'Persona (ficticio)'));
select pruebas.ok('la salida guarda la clave de envío',
  (select clave_envio from public.movimientos where id = pruebas.v('salida_clave')) = '00000000-0000-4000-8000-000000000070');
select pruebas.falla('el mismo envío no se registra dos veces',
  format('select public.registrar_salida(%L, %L::jsonb, %L, null, %L)', pruebas.v('pa'),
    jsonb_build_array(jsonb_build_object('material_id', pruebas.v('caja'), 'cantidad', 2, 'unidad', 'u')),
    'Prueba de clave (ficticio)', 'Persona (ficticio)'), 'ya se había guardado');
select pruebas.ok('después del rechazo sigue habiendo una sola salida con esa clave',
  (select count(*) from public.movimientos where destino = 'Prueba de clave (ficticio)') = 1);

select set_config('request.headers', '{"x-clave-envio":"00000000-0000-4000-8000-000000000071"}', false);
select public.registrar_traslado(pruebas.v('pa'),
  jsonb_build_array(jsonb_build_object('material_id', pruebas.v('caja'), 'cantidad', 1, 'unidad', 'u')),
  'Bodega de la empresa', 'Traslado con clave (ficticio)');
select pruebas.ok('un traslado con clave se registra completo',
  (select count(*) from public.movimientos where clave_envio = '00000000-0000-4000-8000-000000000071') = 1);

select set_config('request.headers', '{}', false);
select public.registrar_salida(pruebas.v('pa'),
  jsonb_build_array(jsonb_build_object('material_id', pruebas.v('caja'), 'cantidad', 1, 'unidad', 'u')),
  'Sin clave (ficticio)', null, 'Persona (ficticio)');
select public.registrar_salida(pruebas.v('pa'),
  jsonb_build_array(jsonb_build_object('material_id', pruebas.v('caja'), 'cantidad', 1, 'unidad', 'u')),
  'Sin clave (ficticio)', null, 'Persona (ficticio)');
select pruebas.ok('sin clave de envío se puede registrar dos veces (comportamiento anterior)',
  (select count(*) from public.movimientos where destino = 'Sin clave (ficticio)') = 2);

select pruebas.falla('no se acepta el mismo material dos veces en un registro',
  format('select public.registrar_salida(%L, %L::jsonb, %L, null, %L)', pruebas.v('pa'),
    jsonb_build_array(
      jsonb_build_object('material_id', pruebas.v('caja'), 'cantidad', 1, 'unidad', 'u'),
      jsonb_build_object('material_id', pruebas.v('caja'), 'cantidad', 2, 'unidad', 'u')),
    'Repetido (ficticio)', 'Persona (ficticio)'), 'dos veces en la lista');
reset role;

select count(*) filter (where ok) as aprobadas, count(*) filter (where not ok) as fallidas from pruebas.resultados;
select nombre, detalle from pruebas.resultados where not ok order by n;
do $$
declare
  v_fallas text;
begin
  select string_agg(nombre || ': ' || coalesce(detalle, 'resultado inesperado'), E'\n' order by n)
  into v_fallas from pruebas.resultados where not ok;
  if v_fallas is not null then raise exception E'Fallaron pruebas de endurecimiento:\n%', v_fallas; end if;
end;
$$;
rollback;
