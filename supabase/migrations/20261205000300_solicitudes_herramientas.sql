-- =============================================================================
-- Migración 15 · Solicitudes de herramientas (Fase 2).
--
-- Quien trabaja en la obra (técnico, residente, gerente, compras o bodeguero:
-- todos menos «solo lectura») pide una herramienta disponible desde la app.
-- El bodeguero o el residente (supervisor) la despacha —se registra el préstamo
-- a nombre de quien la pidió— o la rechaza con motivo. Quien pidió puede
-- cancelar mientras siga pendiente.
--
-- La asignación directa (sin solicitud) sigue siendo prestar_herramienta.
-- Nada se edita a mano: todo pasa por estas funciones.
-- =============================================================================

create type public.estado_solicitud_herramienta as enum ('pendiente', 'despachada', 'rechazada', 'cancelada');

create table public.solicitudes_herramienta (
  id                 uuid primary key default gen_random_uuid(),
  numero             bigint generated always as identity unique,
  herramienta_id     uuid not null references public.herramientas (id),
  proyecto_id        uuid not null references public.proyectos (id),
  solicitado_por     uuid not null references public.perfiles (id),
  solicitado_en      timestamptz not null default now(),
  devolver_antes_de  date,
  notas              text,
  estado             public.estado_solicitud_herramienta not null default 'pendiente',
  atendido_por       uuid references public.perfiles (id),
  atendido_en        timestamptz,
  respuesta          text,
  prestamo_id        uuid unique references public.prestamos (id),
  constraint solicitud_atendida check (
    (estado = 'pendiente') = (atendido_en is null)),
  constraint solicitud_despachada check (
    (estado = 'despachada') = (prestamo_id is not null)),
  constraint solicitud_rechazo_con_motivo check (
    estado <> 'rechazada' or length(trim(coalesce(respuesta, ''))) > 0)
);
create index solicitudes_herramienta_proyecto_idx on public.solicitudes_herramienta (proyecto_id, estado);
create index solicitudes_herramienta_herr_idx on public.solicitudes_herramienta (herramienta_id, solicitado_en desc);
-- Una persona no pide dos veces la misma herramienta mientras la primera siga pendiente.
create unique index solicitudes_herramienta_una_pendiente
  on public.solicitudes_herramienta (herramienta_id, solicitado_por) where estado = 'pendiente';

alter table public.solicitudes_herramienta enable row level security;
revoke all on public.solicitudes_herramienta from anon, authenticated;
grant select on public.solicitudes_herramienta to authenticated;
create policy solicitudes_herramienta_leer on public.solicitudes_herramienta for select to authenticated
  using (proyecto_id in (select interno.mis_proyectos()));

create trigger auditar after insert or update or delete on public.solicitudes_herramienta
  for each row execute function interno.auditar();

-- -----------------------------------------------------------------------------
-- Funciones
-- -----------------------------------------------------------------------------
create or replace function public.solicitar_herramienta(
  p_herramienta uuid, p_devolver_antes_de date default null, p_notas text default null)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_h public.herramientas;
  v_id uuid;
begin
  select * into v_h from public.herramientas where id = p_herramienta;
  perform interno.exigir(v_h.id is not null, 'La herramienta no existe');
  perform interno.exigir(v_h.proyecto_id is not null, 'La herramienta está en la bodega de la empresa: pídele a bodega que la traiga al proyecto');
  perform interno.exigir_proyecto_activo(v_h.proyecto_id);
  perform interno.exigir(
    interno.es_admin()
      or interno.tiene_rol(v_h.proyecto_id, array['compras', 'gerente', 'bodeguero', 'residente', 'tecnico']::public.rol_proyecto[]),
    'No tienes permiso para pedir herramientas en este proyecto', '42501');
  perform interno.exigir(v_h.estado = 'disponible', format('La herramienta no está disponible (estado: %s)', v_h.estado));
  perform interno.exigir(p_devolver_antes_de is null or p_devolver_antes_de >= current_date,
    'La fecha de devolución no puede ser anterior a hoy');
  perform interno.exigir(
    not exists (select 1 from public.solicitudes_herramienta
                where herramienta_id = p_herramienta and solicitado_por = auth.uid() and estado = 'pendiente'),
    'Ya pediste esta herramienta y tu solicitud sigue pendiente');

  insert into public.solicitudes_herramienta (herramienta_id, proyecto_id, solicitado_por, devolver_antes_de, notas)
  values (p_herramienta, v_h.proyecto_id, auth.uid(), p_devolver_antes_de, nullif(trim(p_notas), ''))
  returning id into v_id;
  return v_id;
end;
$$;

-- Despachar: se registra el préstamo a nombre de quien pidió.
create or replace function public.despachar_solicitud_herramienta(
  p_solicitud uuid, p_devolver_antes_de date default null, p_notas text default null)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_s public.solicitudes_herramienta;
  v_prestamo uuid;
  v_hasta date;
begin
  select * into v_s from public.solicitudes_herramienta where id = p_solicitud for update;
  perform interno.exigir(v_s.id is not null, 'La solicitud no existe');
  perform interno.exigir(v_s.estado = 'pendiente', 'La solicitud ya fue atendida o cancelada');
  perform interno.exigir(
    interno.es_admin() or interno.tiene_rol(v_s.proyecto_id, array['bodeguero', 'residente']::public.rol_proyecto[]),
    'Solo el bodeguero o el residente despachan herramientas', '42501');
  perform interno.exigir(
    exists (select 1 from public.herramientas where id = v_s.herramienta_id and proyecto_id = v_s.proyecto_id),
    'La herramienta ya no está en este proyecto');

  v_hasta := coalesce(p_devolver_antes_de, v_s.devolver_antes_de);
  -- prestar_herramienta vuelve a validar permisos, proyecto activo y que esté disponible.
  v_prestamo := public.prestar_herramienta(
    v_s.herramienta_id, v_s.solicitado_por, null, v_hasta,
    coalesce(nullif(trim(p_notas), ''), format('Solicitud #%s', v_s.numero)));

  update public.solicitudes_herramienta
  set estado = 'despachada', atendido_por = auth.uid(), atendido_en = now(),
      respuesta = nullif(trim(p_notas), ''), prestamo_id = v_prestamo
  where id = p_solicitud;
  return v_prestamo;
end;
$$;

create or replace function public.rechazar_solicitud_herramienta(p_solicitud uuid, p_motivo text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_s public.solicitudes_herramienta;
begin
  select * into v_s from public.solicitudes_herramienta where id = p_solicitud for update;
  perform interno.exigir(v_s.id is not null, 'La solicitud no existe');
  perform interno.exigir(v_s.estado = 'pendiente', 'La solicitud ya fue atendida o cancelada');
  perform interno.exigir_proyecto_activo(v_s.proyecto_id);
  perform interno.exigir(
    interno.es_admin() or interno.tiene_rol(v_s.proyecto_id, array['bodeguero', 'residente']::public.rol_proyecto[]),
    'Solo el bodeguero o el residente responden solicitudes', '42501');
  perform interno.exigir(length(trim(coalesce(p_motivo, ''))) > 0, 'Escribe el motivo del rechazo');

  update public.solicitudes_herramienta
  set estado = 'rechazada', atendido_por = auth.uid(), atendido_en = now(), respuesta = trim(p_motivo)
  where id = p_solicitud;
end;
$$;

create or replace function public.cancelar_solicitud_herramienta(p_solicitud uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_s public.solicitudes_herramienta;
begin
  select * into v_s from public.solicitudes_herramienta where id = p_solicitud for update;
  perform interno.exigir(v_s.id is not null, 'La solicitud no existe');
  perform interno.exigir(v_s.solicitado_por = auth.uid(), 'Solo quien pidió la herramienta puede cancelar la solicitud', '42501');
  perform interno.exigir(v_s.estado = 'pendiente', 'La solicitud ya fue atendida o cancelada');

  update public.solicitudes_herramienta
  set estado = 'cancelada', atendido_por = auth.uid(), atendido_en = now()
  where id = p_solicitud;
end;
$$;

revoke all on function public.solicitar_herramienta(uuid, date, text) from public, anon;
revoke all on function public.despachar_solicitud_herramienta(uuid, date, text) from public, anon;
revoke all on function public.rechazar_solicitud_herramienta(uuid, text) from public, anon;
revoke all on function public.cancelar_solicitud_herramienta(uuid) from public, anon;
grant execute on function public.solicitar_herramienta(uuid, date, text) to authenticated;
grant execute on function public.despachar_solicitud_herramienta(uuid, date, text) to authenticated;
grant execute on function public.rechazar_solicitud_herramienta(uuid, text) to authenticated;
grant execute on function public.cancelar_solicitud_herramienta(uuid) to authenticated;

-- Con nombres, para las pantallas.
create view public.v_solicitudes_herramienta with (security_invoker = true) as
select
  s.id,
  s.numero,
  s.herramienta_id,
  h.codigo,
  h.nombre          as herramienta,
  h.estado          as estado_herramienta,
  s.proyecto_id,
  s.solicitado_por,
  sol.nombre        as solicitante,
  s.solicitado_en,
  s.devolver_antes_de,
  s.notas,
  s.estado,
  ate.nombre        as atendido_por,
  s.atendido_en,
  s.respuesta,
  s.prestamo_id
from public.solicitudes_herramienta s
join public.herramientas h on h.id = s.herramienta_id
left join public.perfiles sol on sol.id = s.solicitado_por
left join public.perfiles ate on ate.id = s.atendido_por;

revoke all on public.v_solicitudes_herramienta from anon;
grant select on public.v_solicitudes_herramienta to authenticated;

-- Bodega recibe al instante las solicitudes nuevas.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.solicitudes_herramienta;
  end if;
end;
$$;

-- resumen_cierre: las solicitudes pendientes no bloquean, pero se cuentan como aviso.
create or replace function public.resumen_cierre(p_proyecto uuid)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform interno.exigir(
    interno.es_admin() or p_proyecto in (select interno.mis_proyectos()),
    'No tienes acceso a este proyecto', '42501');

  return jsonb_build_object(
    'materiales_con_existencia',
      (select count(*) from public.saldos where proyecto_id = p_proyecto and cantidad > 0),
    'herramientas_asignadas',
      (select count(*) from public.herramientas where proyecto_id = p_proyecto),
    'herramientas_prestadas',
      (select count(*) from public.herramientas where proyecto_id = p_proyecto and estado = 'prestada'),
    'compras_pendientes',
      (select count(*) from public.compras_urgentes where proyecto_id = p_proyecto and estado = 'pendiente'),
    'entradas_sin_revisar',
      (select count(*) from public.movimientos m
       where m.proyecto_id = p_proyecto and m.requiere_revision
         and not exists (select 1 from public.revisiones_entrada r where r.movimiento_id = m.id)
         and not exists (select 1 from public.movimientos x where x.movimiento_revertido_id = m.id)),
    'requisiciones_abiertas',
      (select count(*) from public.requisiciones
       where proyecto_id = p_proyecto and estado in ('borrador', 'enviada', 'aprobada', 'comprada')),
    'lineas_costo_estimado',
      (select count(*) from public.movimiento_lineas_costo c
       join public.movimiento_lineas l on l.id = c.linea_id
       join public.movimientos m on m.id = l.movimiento_id
       where c.proyecto_id = p_proyecto and c.costo_estimado
         and m.tipo in ('entrada', 'carga_inicial')
         and not exists (select 1 from public.valorizaciones v where v.linea_id = c.linea_id)
         and not exists (select 1 from public.movimientos x where x.movimiento_revertido_id = m.id)),
    'solicitudes_pendientes',
      (select count(*) from public.solicitudes_herramienta where proyecto_id = p_proyecto and estado = 'pendiente')
  );
end;
$$;
