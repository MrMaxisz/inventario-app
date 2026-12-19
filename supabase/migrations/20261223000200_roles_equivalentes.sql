-- El residente suplente hereda los permisos del residente en un solo lugar:
-- toda regla que pide «residente» también lo acepta. Las comparaciones van en
-- texto para no depender de que el valor nuevo del enum ya esté confirmado.

create or replace function interno.rol_equivalente(p_rol public.rol_proyecto, p_roles public.rol_proyecto[])
returns boolean
language sql immutable set search_path = ''
as $$
  select p_rol::text = any (p_roles::text[])
      or (p_rol::text = 'residente_suplente' and 'residente' = any (p_roles::text[]))
$$;
comment on function interno.rol_equivalente(public.rol_proyecto, public.rol_proyecto[]) is
  'El rol cumple la lista: el residente suplente cuenta como residente.';

create or replace function interno.tiene_rol(p_proyecto uuid, p_roles public.rol_proyecto[])
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1
    from public.proyecto_miembros m
    join public.perfiles pf on pf.id = m.usuario_id and pf.activo
    where m.proyecto_id = p_proyecto and m.usuario_id = auth.uid()
      and interno.rol_equivalente(m.rol, p_roles))
$$;

create or replace function interno.tiene_rol_en_alguno(p_roles public.rol_proyecto[])
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1
    from public.proyecto_miembros m
    join public.perfiles pf on pf.id = m.usuario_id and pf.activo
    join public.proyectos pr on pr.id = m.proyecto_id and pr.estado = 'activo'
    where m.usuario_id = auth.uid() and interno.rol_equivalente(m.rol, p_roles))
$$;

-- «Ajustes y reversiones» también para el suplente.
alter table public.proyecto_miembros drop constraint ajustes_solo_bodega;
alter table public.proyecto_miembros add constraint ajustes_solo_bodega
  check (not ajustes or rol::text in ('gerente', 'bodeguero', 'residente', 'residente_suplente'));

-- El suplente también puede ser el encargado de bodega.
create or replace function interno.validar_encargado()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.encargado_bodega_id is not null and not exists (
    select 1 from public.proyecto_miembros
    where proyecto_id = new.id and usuario_id = new.encargado_bodega_id
      and rol::text in ('bodeguero', 'residente', 'residente_suplente'))
  then
    raise exception 'El encargado de bodega debe estar asignado al proyecto como bodeguero, residente o residente suplente';
  end if;
  return new;
end;
$$;

create or replace function interno.liberar_encargado()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'DELETE' or new.rol::text not in ('bodeguero', 'residente', 'residente_suplente') then
    update public.proyectos
    set encargado_bodega_id = null
    where id = old.proyecto_id and encargado_bodega_id = old.usuario_id;
  end if;
  return null;
end;
$$;

revoke all on function interno.rol_equivalente(public.rol_proyecto, public.rol_proyecto[]) from public, anon, authenticated;
