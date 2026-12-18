-- Traslados entre obras con confirmación.
--
-- Antes, un traslado solo restaba en la obra que enviaba: el destino era texto libre y la
-- obra que recibía no registraba nada, así que el material desaparecía del sistema.
-- Ahora:
--   1. La obra A envía (enviar_traslado): sale de su inventario con su costo promedio y el
--      traslado queda «en camino».
--   2. La obra B confirma lo que llegó (recibir_traslado): entra a su inventario con el
--      mismo costo que traía. Si llegó menos, se anota la diferencia y el motivo.
--   3. Mientras está en camino, la obra A puede cancelarlo (cancelar_traslado): el envío se
--      revierte y el material vuelve a su inventario.
--
-- La llegada se registra como movimiento tipo «traslado» con cantidad positiva. Así, en los
-- reportes «trasladado» queda neto (lo enviado menos lo recibido de otras obras) y se sigue
-- cumpliendo: existencia = recibido − consumido − trasladado + ajustes.
--
-- El traslado a la bodega de la empresa o fuera de la app (registrar_traslado) no cambia.

create type public.estado_traslado as enum ('en_camino', 'recibido', 'cancelado');

create table public.traslados (
  id                         uuid primary key default gen_random_uuid(),
  numero                     bigint generated always as identity unique,
  proyecto_id                uuid not null references public.proyectos (id),  -- obra que envía
  proyecto_destino           uuid not null references public.proyectos (id),  -- obra que recibe
  -- Nombres al momento del envío: quien está en una sola de las dos obras no ve la otra.
  origen_nombre              text not null,
  destino_nombre             text not null,
  estado                     public.estado_traslado not null default 'en_camino',
  motivo                     text not null check (length(trim(motivo)) > 0),
  notas                      text,
  movimiento_salida_id       uuid not null unique references public.movimientos (id),
  movimiento_entrada_id      uuid unique references public.movimientos (id),
  movimiento_cancelacion_id  uuid unique references public.movimientos (id),
  enviado_por                uuid not null references public.perfiles (id),
  enviado_en                 timestamptz not null default now(),
  recibido_por               uuid references public.perfiles (id),
  recibido_en                timestamptz,
  notas_recepcion            text,
  cancelado_por              uuid references public.perfiles (id),
  cancelado_en               timestamptz,
  motivo_cancelacion         text,
  constraint traslado_a_otra_obra check (proyecto_id <> proyecto_destino),
  constraint traslado_recibido check ((estado = 'recibido') = (movimiento_entrada_id is not null and recibido_en is not null)),
  constraint traslado_cancelado check ((estado = 'cancelado') = (movimiento_cancelacion_id is not null and cancelado_en is not null))
);
create index traslados_origen_idx on public.traslados (proyecto_id, enviado_en desc);
create index traslados_destino_idx on public.traslados (proyecto_destino, enviado_en desc);

create table public.traslado_lineas (
  id                      uuid primary key default gen_random_uuid(),
  traslado_id             uuid not null references public.traslados (id),
  proyecto_id             uuid not null references public.proyectos (id),  -- obra que envía
  linea_salida_id         uuid not null unique references public.movimiento_lineas (id),
  material_id             uuid not null references public.materiales (id),
  cantidad                numeric(14, 4) not null check (cantidad > 0),     -- en la unidad enviada
  unidad                  text not null references public.unidades (codigo),
  factor                  numeric(14, 6) not null check (factor > 0),
  cantidad_base           numeric(14, 4) not null check (cantidad_base > 0),
  cantidad_recibida       numeric(14, 4) check (cantidad_recibida >= 0 and cantidad_recibida <= cantidad),
  cantidad_recibida_base  numeric(14, 4) check (cantidad_recibida_base >= 0 and cantidad_recibida_base <= cantidad_base)
);
create index traslado_lineas_traslado_idx on public.traslado_lineas (traslado_id);

create trigger auditar after insert or update or delete on public.traslados
  for each row execute function interno.auditar();
create trigger auditar after insert or update or delete on public.traslado_lineas
  for each row execute function interno.auditar();

-- Lo ven las dos obras (sin el rol de transporte, que solo ve lo suyo). Sin costos: el
-- valor está en los movimientos, protegidos por «ver costos» en cada obra.
alter table public.traslados enable row level security;
alter table public.traslado_lineas enable row level security;
revoke all on public.traslados, public.traslado_lineas from public, anon, authenticated;
grant select on public.traslados, public.traslado_lineas to authenticated;

create policy traslados_leer on public.traslados for select to authenticated
  using (
    interno.es_admin()
    or (proyecto_id in (select interno.mis_proyectos())
        and not interno.tiene_rol(proyecto_id, array['transporte']::public.rol_proyecto[]))
    or (proyecto_destino in (select interno.mis_proyectos())
        and not interno.tiene_rol(proyecto_destino, array['transporte']::public.rol_proyecto[])));
create policy traslado_lineas_leer on public.traslado_lineas for select to authenticated
  using (traslado_id in (select t.id from public.traslados t));

-- ------------------------------------------------------------------ obras destino

-- Obras activas a las que se puede enviar. Quien envía no tiene que estar en la obra
-- destino, así que esta función le muestra solo código y nombre.
create function public.obras_para_traslado(p_proyecto uuid)
returns table (id uuid, codigo text, nombre text)
language plpgsql security definer set search_path = ''
as $$
begin
  perform interno.exigir_proyecto_activo(p_proyecto);
  perform interno.exigir(
    interno.es_admin() or interno.tiene_rol(p_proyecto, array['bodeguero', 'residente']::public.rol_proyecto[]),
    'Solo el bodeguero o el residente registran traslados', '42501');
  return query
    select pr.id, pr.codigo, pr.nombre from public.proyectos pr
    where pr.estado = 'activo' and pr.id <> p_proyecto
    order by pr.codigo;
end;
$$;
revoke all on function public.obras_para_traslado(uuid) from public, anon;
grant execute on function public.obras_para_traslado(uuid) to authenticated;

-- ------------------------------------------------------------------ reversión

-- La reversión pasa a una función interna (sin revisar permisos) para que cancelar un
-- traslado pueda devolver el envío aunque quien cancela no tenga el permiso de ajustes.
create function interno.revertir(p_movimiento uuid, p_motivo text)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_orig public.movimientos;
  v_mov uuid;
  v_l record;
  v_costo numeric;
begin
  select * into v_orig from public.movimientos where id = p_movimiento;
  perform interno.exigir(v_orig.id is not null, 'El movimiento no existe');
  perform interno.exigir(v_orig.tipo <> 'reversion', 'Una reversión no se revierte: registra un ajuste');
  perform interno.exigir(
    not exists (select 1 from public.movimientos where movimiento_revertido_id = p_movimiento),
    'Este movimiento ya fue revertido');

  insert into public.movimientos
    (proyecto_id, tipo, registrado_por, requisicion_id, numero_oc, movimiento_revertido_id, motivo)
  values
    (v_orig.proyecto_id, 'reversion', auth.uid(), v_orig.requisicion_id, v_orig.numero_oc, p_movimiento,
     nullif(trim(p_motivo), ''))
  returning id into v_mov;

  for v_l in
    select ml.*, coalesce(v.costo_nuevo, c.costo_unitario_base) as costo
    from public.movimiento_lineas ml
    join public.movimiento_lineas_costo c on c.linea_id = ml.id
    left join public.valorizaciones v on v.linea_id = ml.id
    where ml.movimiento_id = p_movimiento
    order by ml.material_id
  loop
    v_costo := interno.aplicar_linea(v_orig.proyecto_id, v_l.material_id, -v_l.delta_base, v_l.costo);
    perform interno.insertar_linea(v_mov, v_orig.proyecto_id, v_l.material_id, v_l.cantidad, v_l.unidad,
                                   v_l.factor, -v_l.delta_base, v_costo, false, v_l.requisicion_linea_id);
  end loop;

  -- Si se revirtió una recepción, la requisición vuelve a "comprada".
  if v_orig.requisicion_id is not null then
    update public.requisiciones r
    set estado = 'comprada', recibida_en = null
    where r.id = v_orig.requisicion_id and r.estado = 'recibida'
      and exists (select 1 from public.requisicion_lineas rl
                  where rl.requisicion_id = r.id and interno.pendiente_linea_requisicion(rl.id) > 0);
  end if;

  return v_mov;
end;
$$;
revoke all on function interno.revertir(uuid, text) from public, anon, authenticated;

create or replace function public.revertir_movimiento(p_movimiento uuid, p_motivo text)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_orig public.movimientos;
begin
  select * into v_orig from public.movimientos where id = p_movimiento;
  perform interno.exigir(v_orig.id is not null, 'El movimiento no existe');
  perform interno.exigir_proyecto_activo(v_orig.proyecto_id);
  perform interno.exigir(interno.es_admin() or interno.tiene_permiso(v_orig.proyecto_id, 'ajustes'),
    'No tienes el permiso de hacer ajustes en este proyecto', '42501');
  -- Revertir una sola punta de un traslado dejaría el material duplicado o perdido.
  perform interno.exigir(
    not exists (select 1 from public.traslados where movimiento_salida_id = p_movimiento),
    'Este movimiento es el envío de un traslado a otra obra. Mientras esté en camino, cancélalo desde Traslados.');
  perform interno.exigir(
    not exists (select 1 from public.traslados where movimiento_entrada_id = p_movimiento),
    'Este movimiento es la llegada de un traslado y no se revierte. Si la cantidad no cuadra, registra un ajuste.');
  return interno.revertir(p_movimiento, p_motivo);
end;
$$;

-- ------------------------------------------------------------------ enviar

create function public.enviar_traslado(
  p_proyecto uuid, p_destino uuid, p_lineas jsonb, p_motivo text, p_notas text default null)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_origen public.proyectos;
  v_destino public.proyectos;
  v_mov uuid;
  v_traslado uuid;
begin
  perform interno.exigir_proyecto_activo(p_proyecto);
  perform interno.exigir(
    interno.es_admin() or interno.tiene_rol(p_proyecto, array['bodeguero', 'residente']::public.rol_proyecto[]),
    'Solo el bodeguero o el residente registran traslados', '42501');
  perform interno.exigir(length(trim(coalesce(p_motivo, ''))) > 0, 'Escribe el motivo del traslado');
  perform interno.exigir(p_destino is distinct from p_proyecto, 'Elige otra obra: no se puede trasladar a la misma');

  select * into v_origen from public.proyectos where id = p_proyecto;
  -- La obra destino se bloquea hasta terminar, para que no la archiven a la vez.
  select * into v_destino from public.proyectos where id = p_destino for share;
  perform interno.exigir(v_destino.id is not null, 'La obra destino no existe');
  perform interno.exigir(v_destino.estado = 'activo', 'La obra destino está archivada: no puede recibir material');

  v_mov := interno.registrar_movimiento('traslado', p_proyecto, p_lineas, null, null,
             v_destino.codigo || ' · ' || v_destino.nombre, null, p_motivo, p_notas);

  insert into public.traslados
    (proyecto_id, proyecto_destino, origen_nombre, destino_nombre, motivo, notas,
     movimiento_salida_id, enviado_por)
  values
    (p_proyecto, p_destino, v_origen.codigo || ' · ' || v_origen.nombre, v_destino.codigo || ' · ' || v_destino.nombre,
     trim(p_motivo), nullif(trim(p_notas), ''), v_mov, auth.uid())
  returning id into v_traslado;

  insert into public.traslado_lineas
    (traslado_id, proyecto_id, linea_salida_id, material_id, cantidad, unidad, factor, cantidad_base)
  select v_traslado, p_proyecto, ml.id, ml.material_id, ml.cantidad, ml.unidad, ml.factor, -ml.delta_base
  from public.movimiento_lineas ml
  where ml.movimiento_id = v_mov;

  return v_traslado;
end;
$$;
revoke all on function public.enviar_traslado(uuid, uuid, jsonb, text, text) from public, anon;
grant execute on function public.enviar_traslado(uuid, uuid, jsonb, text, text) to authenticated;

-- ------------------------------------------------------------------ recibir

-- p_lineas (opcional): [{linea_id, cantidad}] con lo que llegó, en la unidad enviada.
-- Las líneas que no vienen se reciben completas. Si llegó menos, p_notas explica por qué.
create function public.recibir_traslado(p_traslado uuid, p_lineas jsonb default null, p_notas text default null)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_t public.traslados;
  v_l record;
  v_dato jsonb;
  v_cant numeric;
  v_base numeric;
  v_mov uuid;
  v_costo numeric;
  v_hay_diferencia boolean := false;
  v_llega boolean := false;
begin
  select * into v_t from public.traslados where id = p_traslado for update;
  perform interno.exigir(v_t.id is not null, 'El traslado no existe');
  perform interno.exigir_proyecto_activo(v_t.proyecto_destino);
  perform interno.exigir(
    interno.es_admin() or interno.tiene_rol(v_t.proyecto_destino, array['bodeguero', 'residente']::public.rol_proyecto[]),
    'Solo el bodeguero o el residente de la obra que recibe confirman el traslado', '42501');
  perform interno.exigir(v_t.estado = 'en_camino',
    case v_t.estado when 'recibido' then 'Este traslado ya se recibió' else 'Este traslado fue cancelado' end);

  if p_lineas is not null then
    perform interno.exigir(jsonb_typeof(p_lineas) = 'array', 'Formato de líneas no válido');
    perform interno.exigir(
      not exists (
        select 1 from jsonb_array_elements(p_lineas) a
        where not exists (select 1 from public.traslado_lineas tl
                          where tl.traslado_id = p_traslado and tl.id = interno.uuid_o_nulo(a ->> 'linea_id'))),
      'Una de las líneas no es de este traslado');
  end if;

  -- Primero se valida y anota lo recibido de cada línea.
  for v_l in
    select * from public.traslado_lineas where traslado_id = p_traslado order by material_id, id
  loop
    select a into v_dato from jsonb_array_elements(coalesce(p_lineas, '[]')) a
    where interno.uuid_o_nulo(a ->> 'linea_id') = v_l.id limit 1;
    if v_dato is null then
      v_cant := v_l.cantidad;
    else
      begin
        v_cant := round((v_dato ->> 'cantidad')::numeric, 4);
      exception when others then
        raise exception 'La cantidad recibida no es un número';
      end;
      perform interno.exigir(v_cant is not null and v_cant >= 0, 'La cantidad recibida no puede ser negativa');
      perform interno.exigir(v_cant <= v_l.cantidad,
        'No se puede recibir más de lo enviado. Si llegó de más, recíbelo completo y registra un ajuste.');
    end if;
    v_base := case when v_cant = v_l.cantidad then v_l.cantidad_base else round(v_cant * v_l.factor, 4) end;
    v_hay_diferencia := v_hay_diferencia or v_cant < v_l.cantidad;
    v_llega := v_llega or v_base > 0;
    update public.traslado_lineas
    set cantidad_recibida = v_cant, cantidad_recibida_base = v_base
    where id = v_l.id;
  end loop;

  perform interno.exigir(v_llega,
    'No puedes recibir cero de todo. Si no llegó nada, avisa a la obra que envió para que cancele el traslado.');
  perform interno.exigir(not v_hay_diferencia or length(trim(coalesce(p_notas, ''))) > 0,
    'Llegó menos de lo enviado: explica la diferencia en las notas');

  insert into public.movimientos
    (proyecto_id, tipo, registrado_por, destino, motivo, notas)
  values
    (v_t.proyecto_destino, 'traslado', auth.uid(), 'Llega de ' || v_t.origen_nombre,
     'Traslado TR-' || lpad(v_t.numero::text, 4, '0') || ': ' || v_t.motivo, nullif(trim(p_notas), ''))
  returning id into v_mov;

  -- Entra con el mismo costo con que salió de la obra que envió.
  for v_l in
    select tl.*, coalesce(v.costo_nuevo, c.costo_unitario_base) as costo
    from public.traslado_lineas tl
    join public.movimiento_lineas_costo c on c.linea_id = tl.linea_salida_id
    left join public.valorizaciones v on v.linea_id = tl.linea_salida_id
    where tl.traslado_id = p_traslado and tl.cantidad_recibida_base > 0
    order by tl.material_id, tl.id
  loop
    v_costo := interno.aplicar_linea(v_t.proyecto_destino, v_l.material_id, v_l.cantidad_recibida_base, v_l.costo);
    perform interno.insertar_linea(v_mov, v_t.proyecto_destino, v_l.material_id, v_l.cantidad_recibida, v_l.unidad,
                                   v_l.factor, v_l.cantidad_recibida_base, v_costo, false, null);
  end loop;

  update public.traslados
  set estado = 'recibido', movimiento_entrada_id = v_mov, recibido_por = auth.uid(), recibido_en = now(),
      notas_recepcion = nullif(trim(p_notas), '')
  where id = p_traslado;

  return v_mov;
end;
$$;
revoke all on function public.recibir_traslado(uuid, jsonb, text) from public, anon;
grant execute on function public.recibir_traslado(uuid, jsonb, text) to authenticated;

-- ------------------------------------------------------------------ cancelar

create function public.cancelar_traslado(p_traslado uuid, p_motivo text)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_t public.traslados;
  v_mov uuid;
begin
  select * into v_t from public.traslados where id = p_traslado for update;
  perform interno.exigir(v_t.id is not null, 'El traslado no existe');
  perform interno.exigir_proyecto_activo(v_t.proyecto_id);
  perform interno.exigir(
    interno.es_admin() or interno.tiene_rol(v_t.proyecto_id, array['bodeguero', 'residente']::public.rol_proyecto[]),
    'Solo el bodeguero o el residente de la obra que envió cancelan el traslado', '42501');
  perform interno.exigir(v_t.estado = 'en_camino',
    case v_t.estado when 'recibido' then 'El traslado ya se recibió: no se puede cancelar' else 'Este traslado ya fue cancelado' end);
  perform interno.exigir(length(trim(coalesce(p_motivo, ''))) > 0, 'Escribe por qué se cancela');

  v_mov := interno.revertir(v_t.movimiento_salida_id,
             'Traslado TR-' || lpad(v_t.numero::text, 4, '0') || ' cancelado: ' || trim(p_motivo));

  update public.traslados
  set estado = 'cancelado', movimiento_cancelacion_id = v_mov, cancelado_por = auth.uid(), cancelado_en = now(),
      motivo_cancelacion = trim(p_motivo)
  where id = p_traslado;

  return v_mov;
end;
$$;
revoke all on function public.cancelar_traslado(uuid, text) from public, anon;
grant execute on function public.cancelar_traslado(uuid, text) to authenticated;

-- ------------------------------------------------------------------ archivar

-- Una obra con traslados en camino (que envía o que recibe) no se archiva.
create function interno.sin_traslados_en_camino()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_n integer;
begin
  if new.estado = 'archivado' and old.estado is distinct from 'archivado' then
    select count(*) into v_n from public.traslados
    where estado = 'en_camino' and (proyecto_id = new.id or proyecto_destino = new.id);
    if v_n > 0 then
      raise exception 'Hay % % en camino desde o hacia esta obra. Recíbelos o cancélalos antes de archivar.',
        v_n, case when v_n = 1 then 'traslado' else 'traslados' end;
    end if;
  end if;
  return new;
end;
$$;
create trigger sin_traslados_en_camino before update of estado on public.proyectos
  for each row execute function interno.sin_traslados_en_camino();

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.traslados;
  end if;
end;
$$;
