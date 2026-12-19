-- El supervisor cuenta como residente y el auxiliar como técnico, igual que el
-- residente suplente y el jefe de bodega (ver 20261223000200_roles_equivalentes.sql).
create or replace function interno.rol_equivalente(p_rol public.rol_proyecto, p_roles public.rol_proyecto[])
returns boolean
language sql immutable set search_path = ''
as $$
  select p_rol::text = any (p_roles::text[])
      or (p_rol::text in ('residente_suplente', 'supervisor') and 'residente' = any (p_roles::text[]))
      or (p_rol::text = 'jefe_bodega' and 'bodeguero' = any (p_roles::text[]))
      or (p_rol::text = 'auxiliar' and 'tecnico' = any (p_roles::text[]))
$$;
comment on function interno.rol_equivalente(public.rol_proyecto, public.rol_proyecto[]) is
  'El rol cumple la lista: residente suplente y supervisor cuentan como residente, jefe de bodega como bodeguero y auxiliar como técnico.';
revoke all on function interno.rol_equivalente(public.rol_proyecto, public.rol_proyecto[]) from public, anon, authenticated;

alter table public.proyecto_miembros drop constraint ajustes_solo_bodega;
alter table public.proyecto_miembros add constraint ajustes_solo_bodega
  check (not ajustes or rol::text in ('gerente', 'jefe_bodega', 'bodeguero', 'residente', 'residente_suplente', 'supervisor'));

create or replace function interno.validar_encargado()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.encargado_bodega_id is not null and not exists (
    select 1 from public.proyecto_miembros
    where proyecto_id = new.id and usuario_id = new.encargado_bodega_id
      and rol::text in ('jefe_bodega', 'bodeguero', 'residente', 'residente_suplente', 'supervisor'))
  then
    raise exception 'El encargado de bodega debe estar asignado al proyecto como jefe de bodega, bodeguero, residente, residente suplente o supervisor';
  end if;
  return new;
end;
$$;

create or replace function interno.liberar_encargado()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'DELETE' or new.rol::text not in ('jefe_bodega', 'bodeguero', 'residente', 'residente_suplente', 'supervisor') then
    update public.proyectos
    set encargado_bodega_id = null
    where id = old.proyecto_id and encargado_bodega_id = old.usuario_id;
  end if;
  return null;
end;
$$;
