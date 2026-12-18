-- Rango CEO: un administrador con otra etiqueta. Usa los usuarios ficticios
-- de 10_pruebas_flujos.sql.
\set ON_ERROR_STOP on
begin;

create temp table total as select count(*) as obras from public.proyectos;
grant select on total to authenticated;

select pruebas.usuario('gerente');
set role authenticated;
select pruebas.falla('el gerente no nombra CEO',
  format('select public.admin_marcar_ceo(%L, true)', pruebas.v('gerente')), 'Solo el administrador');
select pruebas.ok('cualquiera ve la marca de CEO de los demás (para mostrarla)',
  (select es_ceo from public.perfiles where id = pruebas.v('admin')) = false);
select pruebas.falla('nadie se pone CEO a sí mismo editando su perfil',
  format('update public.perfiles set es_ceo = true where id = %L', pruebas.v('gerente')), 'permission denied');
reset role;

select pruebas.usuario('admin');
set role authenticated;
select public.admin_marcar_ceo(pruebas.v('compras'), true);
select pruebas.ok('hacer CEO también lo hace administrador',
  (select es_ceo and es_admin from public.perfiles where id = pruebas.v('compras')));
select pruebas.ok('la lista de usuarios marca al CEO',
  (select es_ceo from public.admin_listar_usuarios() where id = pruebas.v('compras')));
select pruebas.falla('hace falta decir si es CEO o no',
  format('select public.admin_marcar_ceo(%L, null)', pruebas.v('compras')), 'Indica si es CEO');
select pruebas.falla('el usuario debe existir',
  'select public.admin_marcar_ceo(gen_random_uuid(), true)', 'no existe');
reset role;

-- Como admin, el CEO ve todas las obras y administra usuarios.
select pruebas.usuario('compras');
set role authenticated;
select pruebas.ok('el CEO ve todas las obras',
  (select count(*) from public.proyectos) = (select obras from total) and public.soy_admin());
select pruebas.ok('el CEO administra usuarios',
  (select count(*) from public.admin_listar_usuarios()) > 0);
reset role;

select pruebas.usuario('admin');
set role authenticated;
select public.admin_marcar_ceo(pruebas.v('compras'), false);
select pruebas.ok('quitar CEO lo deja como administrador',
  (select not es_ceo and es_admin from public.perfiles where id = pruebas.v('compras')));
select public.admin_marcar_ceo(pruebas.v('compras'), true);
select public.admin_actualizar_usuario(pruebas.v('compras'), p_es_admin => false);
select pruebas.ok('quitarle administrador también le quita CEO',
  (select not es_ceo and not es_admin from public.perfiles where id = pruebas.v('compras')));
select public.admin_actualizar_usuario(pruebas.v('compras'), p_activo => false);
select pruebas.falla('no se nombra CEO a alguien desactivado',
  format('select public.admin_marcar_ceo(%L, true)', pruebas.v('compras')), 'desactivado');
reset role;

select pruebas.falla('un CEO siempre es administrador (lo exige la base)',
  format('update public.perfiles set es_ceo = true, es_admin = false where id = %L', pruebas.v('gerente')), 'perfiles_ceo_es_admin');
select pruebas.ok('nombrar CEO queda en la bitácora',
  exists (select 1 from public.bitacora where tabla = 'perfiles' and registro_id = pruebas.v('compras')::text));

select count(*) filter (where ok) as aprobadas, count(*) filter (where not ok) as fallidas from pruebas.resultados;
select nombre, detalle from pruebas.resultados where not ok order by n;
do $$
declare
  v_fallas text;
begin
  select string_agg(nombre || ': ' || coalesce(detalle, 'resultado inesperado'), E'\n' order by n)
  into v_fallas from pruebas.resultados where not ok;
  if v_fallas is not null then raise exception E'Fallaron pruebas del rango CEO:\n%', v_fallas; end if;
end;
$$;
rollback;
