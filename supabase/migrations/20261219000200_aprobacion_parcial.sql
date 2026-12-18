-- Aprobación parcial de requisiciones.
-- Al aprobar, Compras puede bajar la cantidad de una línea o quitarla, con un motivo.
-- La línea guarda lo que se pidió originalmente; lo quitado pasa a su propia tabla.
-- Así lo que viene después (OC, recepción, frentes, partidas) trabaja con lo aprobado
-- sin cambios.

alter table public.requisicion_lineas
  add column cantidad_solicitada numeric(14, 4) check (cantidad_solicitada > 0),
  add column motivo_ajuste text;

comment on column public.requisicion_lineas.cantidad_solicitada is
  'Lo que se pidió, en la unidad de la línea, si Compras aprobó menos. Nulo: se aprobó lo pedido.';

create table public.requisicion_lineas_quitadas (
  id uuid primary key default gen_random_uuid(),
  requisicion_id uuid not null references public.requisiciones (id) on delete cascade,
  proyecto_id uuid not null references public.proyectos (id),
  material_id uuid not null references public.materiales (id),
  cantidad numeric(14, 4) not null check (cantidad > 0),
  unidad text not null references public.unidades (codigo),
  frente_id uuid references public.frentes (id),
  notas text,
  motivo text not null check (length(trim(motivo)) > 0),
  quitada_por uuid references public.perfiles (id) default auth.uid(),
  quitada_en timestamptz not null default now()
);
create index requisicion_lineas_quitadas_req_idx on public.requisicion_lineas_quitadas (requisicion_id);

create trigger auditar after insert or update or delete on public.requisicion_lineas_quitadas
  for each row execute function interno.auditar();

alter table public.requisicion_lineas_quitadas enable row level security;
revoke all on public.requisicion_lineas_quitadas from public, anon, authenticated;
grant select on public.requisicion_lineas_quitadas to authenticated;
create policy requisicion_lineas_quitadas_leer on public.requisicion_lineas_quitadas for select to authenticated
  using (proyecto_id in (select interno.mis_proyectos()));
create policy transporte_consulta_limitada on public.requisicion_lineas_quitadas as restrictive for select to authenticated
  using (interno.es_admin() or not interno.tiene_rol(proyecto_id, array['transporte']::public.rol_proyecto[]));

-- Fuera de borrador las líneas no se editan. La única excepción es el ajuste que hace
-- decidir_requisicion al aprobar: marca la transacción y el trigger vuelve a comprobar
-- que la requisición esté enviada y que quien la aprueba tenga el permiso.
create or replace function interno.preparar_linea_requisicion()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_req public.requisiciones;
begin
  select * into v_req from public.requisiciones where id = coalesce(new.requisicion_id, old.requisicion_id);
  if current_setting('inventario.ajuste_aprobacion', true) = 'on'
     and v_req.estado = 'enviada'
     and interno.tiene_permiso(v_req.proyecto_id, 'aprobar_requisiciones') then
    if tg_op = 'DELETE' then
      return old;
    end if;
    if tg_op = 'UPDATE'
       and new.requisicion_id = old.requisicion_id and new.material_id = old.material_id
       and new.unidad = old.unidad and new.cantidad <= old.cantidad then
      new.cantidad_base := round(new.cantidad * new.factor, 4);
      return new;
    end if;
    raise exception 'Al aprobar solo se baja la cantidad o se quita la línea';
  end if;

  if tg_op = 'DELETE' then
    -- El borrado en cascada de una requisición en borrador también pasa por aquí.
    if v_req.id is not null and v_req.estado <> 'borrador' then
      raise exception 'Solo se pueden quitar líneas de una requisición en borrador';
    end if;
    return old;
  end if;
  if v_req.estado <> 'borrador' then
    -- Fuera de borrador solo cambia la cantidad comprada, y eso lo hace la
    -- función marcar_requisicion_comprada (la app no tiene permiso sobre esa columna).
    if tg_op = 'UPDATE'
       and new.material_id = old.material_id and new.cantidad = old.cantidad
       and new.unidad = old.unidad and new.notas is not distinct from old.notas
       and new.cantidad_solicitada is not distinct from old.cantidad_solicitada
       and new.motivo_ajuste is not distinct from old.motivo_ajuste then
      return new;
    end if;
    raise exception 'Solo se pueden cambiar líneas de una requisición en borrador';
  end if;
  if tg_op = 'UPDATE' and new.requisicion_id <> old.requisicion_id then
    raise exception 'No se puede mover una línea a otra requisición';
  end if;
  new.proyecto_id := v_req.proyecto_id;
  new.factor := interno.factor(new.material_id, new.unidad);
  new.cantidad_base := round(new.cantidad * new.factor, 4);
  -- En borrador lo pedido es la cantidad misma.
  new.cantidad_solicitada := null;
  new.motivo_ajuste := null;
  return new;
end;
$$;

drop function public.decidir_requisicion(uuid, boolean, text);

-- p_ajustes (opcional, solo al aprobar): [{linea_id, cantidad, motivo}] con la cantidad
-- aprobada en la unidad de la línea. 0 quita la línea. Cada cambio necesita un motivo
-- (el de la línea o p_motivo como motivo general).
create function public.decidir_requisicion(
  p_requisicion uuid, p_aprobar boolean, p_motivo text default null, p_ajustes jsonb default null)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_r public.requisiciones;
  v_l public.requisicion_lineas;
  v_a jsonb;
  v_cant numeric;
  v_motivo text;
begin
  select * into v_r from public.requisiciones where id = p_requisicion for update;
  perform interno.exigir(v_r.id is not null, 'La requisición no existe');
  perform interno.exigir_proyecto_activo(v_r.proyecto_id);
  perform interno.exigir(interno.tiene_permiso(v_r.proyecto_id, 'aprobar_requisiciones'),
    'Solo el área de compras aprueba o rechaza requisiciones', '42501');
  perform interno.exigir(v_r.estado = 'enviada', 'Solo se decide una requisición enviada');
  if not p_aprobar then
    perform interno.exigir(length(trim(coalesce(p_motivo, ''))) > 0, 'Escribe el motivo del rechazo');
  end if;

  if p_aprobar and p_ajustes is not null then
    perform interno.exigir(jsonb_typeof(p_ajustes) = 'array', 'Los cambios deben ser una lista');
    perform set_config('inventario.ajuste_aprobacion', 'on', true);
    for v_a in select * from jsonb_array_elements(p_ajustes) loop
      select * into v_l from public.requisicion_lineas
      where id = interno.uuid_o_nulo(v_a ->> 'linea_id') and requisicion_id = p_requisicion
      for update;
      perform interno.exigir(found, 'Uno de los materiales no es de esta requisición');
      v_cant := round((v_a ->> 'cantidad')::numeric, 4);
      perform interno.exigir(v_cant is not null and v_cant >= 0, 'La cantidad aprobada debe ser 0 o más');
      perform interno.exigir(v_cant <= v_l.cantidad,
        'Solo puedes aprobar lo pedido o menos. Si hace falta más, pide una requisición nueva');
      continue when v_cant = v_l.cantidad;
      v_motivo := coalesce(nullif(trim(v_a ->> 'motivo'), ''), nullif(trim(p_motivo), ''));
      perform interno.exigir(v_motivo is not null, 'Explica por qué apruebas menos de lo pedido');

      if v_cant = 0 then
        insert into public.requisicion_lineas_quitadas
          (requisicion_id, proyecto_id, material_id, cantidad, unidad, frente_id, notas, motivo)
        values
          (p_requisicion, v_l.proyecto_id, v_l.material_id, coalesce(v_l.cantidad_solicitada, v_l.cantidad),
           v_l.unidad, v_l.frente_id, v_l.notas, v_motivo);
        delete from public.requisicion_lineas where id = v_l.id;
      else
        update public.requisicion_lineas
        set cantidad = v_cant,
            cantidad_solicitada = coalesce(cantidad_solicitada, v_l.cantidad),
            motivo_ajuste = v_motivo
        where id = v_l.id;
      end if;
    end loop;
    perform set_config('inventario.ajuste_aprobacion', 'off', true);
    perform interno.exigir(
      exists (select 1 from public.requisicion_lineas where requisicion_id = p_requisicion),
      'No queda ningún material. Si no apruebas nada, rechaza la requisición');
  end if;

  update public.requisiciones
  set estado = case when p_aprobar then 'aprobada'::public.estado_requisicion
                    else 'rechazada'::public.estado_requisicion end,
      decidido_por = auth.uid(), decidido_en = now(),
      motivo_rechazo = case when p_aprobar then null else p_motivo end
  where id = p_requisicion;
end;
$$;
revoke all on function public.decidir_requisicion(uuid, boolean, text, jsonb) from public, anon;
grant execute on function public.decidir_requisicion(uuid, boolean, text, jsonb) to authenticated;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.requisicion_lineas_quitadas;
  end if;
end;
$$;
