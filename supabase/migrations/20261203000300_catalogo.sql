-- =============================================================================
-- Catálogo editable desde la app (Fase 2).
-- Los permisos de quién crea y edita ya existían (migración de seguridad). Aquí
-- se agregan las reglas que protegen las existencias al editar el catálogo:
--   * la unidad base no cambia si el material ya se usó;
--   * un material no se desactiva si tiene existencia o pedidos abiertos;
--   * una unidad alterna no puede ser la misma unidad base;
--   * el código de una unidad (la llave que usan los movimientos) no se cambia.
-- =============================================================================

-- Unidades: solo se cambian el nombre y el tipo.
revoke update on public.unidades from authenticated;
grant update (nombre, tipo) on public.unidades to authenticated;
alter table public.unidades
  add constraint unidad_codigo_valido check (codigo = trim(codigo) and length(codigo) between 1 and 20),
  add constraint unidad_nombre_valido check (length(trim(nombre)) > 0);

-- ¿El material ya aparece en algún registro? (movimientos, pedidos o compras)
create or replace function interno.material_usado(p_material uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.movimiento_lineas where material_id = p_material)
      or exists (select 1 from public.requisicion_lineas where material_id = p_material)
      or exists (select 1 from public.compra_urgente_lineas where material_id = p_material)
      or exists (select 1 from public.saldos where material_id = p_material)
$$;

create or replace function interno.material_antes()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  new.codigo := trim(new.codigo);
  new.descripcion := trim(new.descripcion);
  new.categoria := coalesce(nullif(trim(new.categoria), ''), 'General');
  new.especificacion := nullif(trim(new.especificacion), '');

  if tg_op = 'UPDATE' then
    if new.unidad_base is distinct from old.unidad_base then
      perform interno.exigir(not interno.material_usado(old.id),
        'No se puede cambiar la unidad base: el material ya tiene movimientos o pedidos. Crea un material nuevo.');
      -- Si la nueva base estaba como unidad alterna, deja de serlo.
      delete from public.material_unidades where material_id = old.id and unidad = new.unidad_base;
    end if;

    if old.activo and not new.activo then
      perform interno.exigir(
        not exists (select 1 from public.saldos where material_id = old.id and cantidad > 0),
        'No se puede desactivar: todavía hay existencia en algún proyecto. Sácala o ajústala primero.');
      perform interno.exigir(
        not exists (
          select 1 from public.requisicion_lineas rl
          join public.requisiciones r on r.id = rl.requisicion_id
          where rl.material_id = old.id and r.estado in ('borrador', 'enviada', 'aprobada', 'comprada')),
        'No se puede desactivar: está en una requisición abierta.');
      perform interno.exigir(
        not exists (
          select 1 from public.compra_urgente_lineas cl
          join public.compras_urgentes c on c.id = cl.compra_id
          where cl.material_id = old.id and c.estado = 'pendiente'),
        'No se puede desactivar: está en una compra urgente pendiente.');
    end if;
  end if;
  return new;
end;
$$;

create trigger material_antes
  before insert or update on public.materiales
  for each row execute function interno.material_antes();

create or replace function interno.material_unidad_antes()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  perform interno.exigir(
    new.unidad <> (select unidad_base from public.materiales where id = new.material_id),
    'Esa ya es la unidad base del material: elige otra unidad para la presentación de compra.');
  return new;
end;
$$;

create trigger material_unidad_antes
  before insert or update on public.material_unidades
  for each row execute function interno.material_unidad_antes();

-- Proveedores: sin espacios sobrantes ni datos vacíos.
create or replace function interno.proveedor_antes()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  new.nombre := trim(new.nombre);
  new.nit := nullif(trim(new.nit), '');
  new.nrc := nullif(trim(new.nrc), '');
  new.contacto := nullif(trim(new.contacto), '');
  new.telefono := nullif(trim(new.telefono), '');
  new.correo := nullif(lower(trim(new.correo)), '');
  return new;
end;
$$;

create trigger proveedor_antes
  before insert or update on public.proveedores
  for each row execute function interno.proveedor_antes();
