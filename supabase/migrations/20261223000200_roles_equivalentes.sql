-- Los roles nuevos heredan los permisos de su rol base en un solo lugar:
-- toda regla que pide «residente» también acepta al residente suplente, y toda
-- regla que pide «bodeguero» también acepta al jefe de bodega. Las comparaciones
-- van en texto para no depender de que los valores nuevos del enum ya estén confirmados.

create or replace function interno.rol_equivalente(p_rol public.rol_proyecto, p_roles public.rol_proyecto[])
returns boolean
language sql immutable set search_path = ''
as $$
  select p_rol::text = any (p_roles::text[])
      or (p_rol::text = 'residente_suplente' and 'residente' = any (p_roles::text[]))
      or (p_rol::text = 'jefe_bodega' and 'bodeguero' = any (p_roles::text[]))
$$;
comment on function interno.rol_equivalente(public.rol_proyecto, public.rol_proyecto[]) is
  'El rol cumple la lista: el residente suplente cuenta como residente y el jefe de bodega como bodeguero.';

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

-- «Ajustes y reversiones» también para el suplente y el jefe de bodega.
alter table public.proyecto_miembros drop constraint ajustes_solo_bodega;
alter table public.proyecto_miembros add constraint ajustes_solo_bodega
  check (not ajustes or rol::text in ('gerente', 'jefe_bodega', 'bodeguero', 'residente', 'residente_suplente'));

-- El suplente y el jefe de bodega también pueden ser el encargado de bodega.
create or replace function interno.validar_encargado()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.encargado_bodega_id is not null and not exists (
    select 1 from public.proyecto_miembros
    where proyecto_id = new.id and usuario_id = new.encargado_bodega_id
      and rol::text in ('jefe_bodega', 'bodeguero', 'residente', 'residente_suplente'))
  then
    raise exception 'El encargado de bodega debe estar asignado al proyecto como jefe de bodega, bodeguero, residente o residente suplente';
  end if;
  return new;
end;
$$;

create or replace function interno.liberar_encargado()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'DELETE' or new.rol::text not in ('jefe_bodega', 'bodeguero', 'residente', 'residente_suplente') then
    update public.proyectos
    set encargado_bodega_id = null
    where id = old.proyecto_id and encargado_bodega_id = old.usuario_id;
  end if;
  return null;
end;
$$;

-- Compras urgentes: bodega (bodeguero o residente) confirma; el gerente o el jefe de
-- bodega aprueban. Solo entonces suma al inventario.
-- Devuelve el id del movimiento creado (o null si se rechazó).
create or replace function public.decidir_compra_urgente(
  p_compra uuid, p_aceptar boolean, p_nota text default null)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_c public.compras_urgentes;
  v_es_gerente boolean;
  v_es_bodega boolean;
  v_mov uuid;
  v_l public.compra_urgente_lineas;
  v_delta numeric;
  v_costo numeric;
begin
  select * into v_c from public.compras_urgentes where id = p_compra for update;
  perform interno.exigir(v_c.id is not null, 'La compra urgente no existe');
  perform interno.exigir_proyecto_activo(v_c.proyecto_id);
  v_es_gerente := interno.es_admin() or interno.tiene_rol(v_c.proyecto_id, array['gerente']::public.rol_proyecto[])
    or exists (select 1 from public.proyecto_miembros m join public.perfiles pf on pf.id = m.usuario_id and pf.activo
               where m.proyecto_id = v_c.proyecto_id and m.usuario_id = auth.uid() and m.rol::text = 'jefe_bodega');
  v_es_bodega := interno.tiene_rol(v_c.proyecto_id, array['bodeguero', 'residente']::public.rol_proyecto[]);
  perform interno.exigir(v_es_gerente or v_es_bodega,
    'Solo el bodeguero o el residente confirman, o el gerente o el jefe de bodega aprueban compras urgentes', '42501');
  perform interno.exigir(v_c.comprado_por <> auth.uid() or interno.es_admin(),
    'Quien hizo la compra no puede confirmarla', '42501');
  perform interno.exigir(v_c.estado = 'pendiente', 'Esta compra ya fue decidida');

  if not p_aceptar then
    perform interno.exigir(length(trim(coalesce(p_nota, ''))) > 0, 'Escribe el motivo del rechazo');
    update public.compras_urgentes
    set estado = 'rechazada', decidido_por = auth.uid(), decidido_en = now(), nota_decision = p_nota
    where id = p_compra;
    return null;
  end if;

  update public.compras_urgentes
  set estado = case when v_es_gerente then 'aprobada'::public.estado_compra_urgente
                    else 'confirmada'::public.estado_compra_urgente end,
      decidido_por = auth.uid(), decidido_en = now(), nota_decision = p_nota
  where id = p_compra;

  insert into public.movimientos
    (proyecto_id, tipo, registrado_por, proveedor_id, documento_tipo, documento_numero,
     compra_urgente_id, persona_usuario_id, destino, comprobante_ruta, notas)
  values
    (v_c.proyecto_id, 'compra_urgente', auth.uid(), v_c.proveedor_id, v_c.documento_tipo, v_c.documento_numero,
     v_c.id, v_c.comprado_por, v_c.motivo, v_c.comprobante_ruta, v_c.proveedor_texto)
  returning id into v_mov;

  for v_l in
    select * from public.compra_urgente_lineas where compra_id = p_compra order by material_id
  loop
    v_delta := round(v_l.cantidad * v_l.factor, 4);
    v_costo := interno.aplicar_linea(v_c.proyecto_id, v_l.material_id, v_delta,
                                     round(v_l.costo_unitario / v_l.factor, 6));
    perform interno.insertar_linea(v_mov, v_c.proyecto_id, v_l.material_id, v_l.cantidad, v_l.unidad,
                                   v_l.factor, v_delta, v_costo, false, null);
  end loop;

  return v_mov;
end;
$$;

revoke all on function interno.rol_equivalente(public.rol_proyecto, public.rol_proyecto[]) from public, anon, authenticated;
