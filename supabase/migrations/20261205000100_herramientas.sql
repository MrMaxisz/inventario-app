-- =============================================================================
-- Migración 13 · Herramientas en la app (Fase 2).
--
-- La base ya tenía las tablas, los permisos y las funciones de préstamo,
-- devolución y cambio de estado o ubicación. Esto agrega:
--   1. Limpieza de la ficha: código y nombre sin espacios sobrantes, campos
--      vacíos como nulos, nombre obligatorio.
--   2. siguiente_codigo_herramienta(): el próximo HER-0001, HER-0002... mirando
--      todas las herramientas (también las que la persona no ve).
--   3. v_herramienta_cambios: cambios de estado y traslados con los nombres de
--      quién los hizo y de los proyectos.
-- =============================================================================

create or replace function interno.herramienta_antes()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  new.codigo := upper(trim(new.codigo));
  new.nombre := trim(coalesce(new.nombre, ''));
  new.marca := nullif(trim(new.marca), '');
  new.modelo := nullif(trim(new.modelo), '');
  new.serie := nullif(trim(new.serie), '');
  new.notas := nullif(trim(new.notas), '');
  if new.nombre = '' then
    raise exception 'Escribe el nombre de la herramienta';
  end if;
  return new;
end;
$$;

create trigger herramienta_antes
  before insert or update on public.herramientas
  for each row execute function interno.herramienta_antes();

-- No se puede repetir un código aunque solo cambien las mayúsculas (va en la etiqueta QR).
create unique index herramientas_codigo_sin_mayusculas on public.herramientas (lower(codigo));

create or replace function public.siguiente_codigo_herramienta()
returns text
language sql stable security definer set search_path = ''
as $$
  select 'HER-' || lpad((coalesce(max(substring(codigo from '^HER-(\d+)$')::integer), 0) + 1)::text, 4, '0')
  from public.herramientas
  where codigo ~ '^HER-\d+$'
$$;

revoke all on function public.siguiente_codigo_herramienta() from public, anon;
grant execute on function public.siguiente_codigo_herramienta() to authenticated;

create view public.v_herramienta_cambios with (security_invoker = true) as
select
  c.id,
  c.herramienta_id,
  c.de_proyecto_id,
  de.codigo        as de_proyecto,
  c.a_proyecto_id,
  a.codigo         as a_proyecto,
  c.de_estado,
  c.a_estado,
  c.motivo,
  per.nombre       as registrado_por,
  c.registrado_en
from public.herramienta_cambios c
left join public.proyectos de on de.id = c.de_proyecto_id
left join public.proyectos a on a.id = c.a_proyecto_id
left join public.perfiles per on per.id = c.registrado_por;

revoke all on public.v_herramienta_cambios from anon;
grant select on public.v_herramienta_cambios to authenticated;
