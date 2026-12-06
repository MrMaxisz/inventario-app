-- =============================================================================
-- Migración 17 · Presupuesto por partidas (Fase 3).
--
-- El presupuesto de cada proyecto se desglosa en partidas (p. ej. «Acometida»,
-- «Iluminación nivel 1»). Cada partida lleva tres montos: materiales, mano de
-- obra e indirectos. Si el presupuesto no viene dividido, se usa una sola
-- partida «General».
--
-- El monto de materiales de cada partida es el MÁXIMO que Compras puede gastar
-- en ella. Pasarlo solo AVISA (no bloquea). Cuenta contra el máximo:
--   · ejecutado:    entradas y compras urgentes confirmadas (valor de sus líneas,
--                   menos las reversiones);
--   · comprometido: lo que falta recibir de requisiciones compradas (con su
--                   precio) y las compras urgentes pendientes.
-- Mano de obra e indirectos: por ahora solo el monto presupuestado.
--
-- Los nombres de las partidas los ve todo el equipo del proyecto (para elegir
-- la partida de una requisición). Los montos van en una tabla aparte que solo
-- ve quien tiene «ver costos», igual que el resto de los costos.
-- presupuestos.monto_usd queda como el total de materiales de las partidas,
-- para que los reportes existentes sigan funcionando.
-- =============================================================================

create table public.partidas (
  id           uuid primary key default gen_random_uuid(),
  proyecto_id  uuid not null references public.proyectos (id),
  codigo       text,                       -- opcional: «1», «2.3»…
  nombre       text not null check (length(trim(nombre)) > 0),
  creado_en    timestamptz not null default now(),
  creado_por   uuid references public.perfiles (id) default auth.uid()
);
create index partidas_proyecto_idx on public.partidas (proyecto_id);
create unique index partidas_nombre_unico on public.partidas (proyecto_id, lower(nombre));

create table public.partida_montos (
  partida_id      uuid primary key references public.partidas (id) on delete cascade,
  proyecto_id     uuid not null references public.proyectos (id),
  materiales_usd  numeric(14, 2) not null default 0 check (materiales_usd >= 0),
  mano_obra_usd   numeric(14, 2) not null default 0 check (mano_obra_usd >= 0),
  indirectos_usd  numeric(14, 2) not null default 0 check (indirectos_usd >= 0),
  actualizado_en  timestamptz not null default now()
);
create index partida_montos_proyecto_idx on public.partida_montos (proyecto_id);

alter table public.requisiciones add column partida_id uuid references public.partidas (id);
alter table public.compras_urgentes add column partida_id uuid references public.partidas (id);
create index requisiciones_partida_idx on public.requisiciones (partida_id) where partida_id is not null;
create index compras_urgentes_partida_idx on public.compras_urgentes (partida_id) where partida_id is not null;

-- Los movimientos no se modifican: la partida de una entrada sin requisición
-- (o una corrección) se guarda aparte.
create table public.movimiento_partida (
  movimiento_id  uuid primary key references public.movimientos (id),
  proyecto_id    uuid not null references public.proyectos (id),
  partida_id     uuid not null references public.partidas (id),
  asignado_por   uuid not null references public.perfiles (id) default auth.uid(),
  asignado_en    timestamptz not null default now()
);
create index movimiento_partida_partida_idx on public.movimiento_partida (partida_id);

-- -----------------------------------------------------------------------------
-- Reglas
-- -----------------------------------------------------------------------------
-- Editan el presupuesto: el administrador o el gerente del proyecto activo.
create or replace function interno.edita_presupuesto(p_proyecto uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.proyectos where id = p_proyecto and estado = 'activo')
         and (interno.es_admin()
              or (interno.tiene_rol(p_proyecto, array['gerente']::public.rol_proyecto[])
                  and interno.puede_ver_costos(p_proyecto)))
$$;

create or replace function interno.partida_antes()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    if exists (select 1 from public.requisiciones where partida_id = old.id)
       or exists (select 1 from public.compras_urgentes where partida_id = old.id)
       or exists (select 1 from public.movimiento_partida where partida_id = old.id) then
      raise exception 'No se puede borrar la partida «%»: ya tiene requisiciones, compras o entradas. Cámbiales la partida primero.', old.nombre;
    end if;
    return old;
  end if;
  new.nombre := regexp_replace(trim(coalesce(new.nombre, '')), '\s+', ' ', 'g');
  new.codigo := nullif(trim(new.codigo), '');
  if new.nombre = '' then
    raise exception 'Escribe el nombre de la partida';
  end if;
  if tg_op = 'UPDATE' and new.proyecto_id <> old.proyecto_id then
    raise exception 'Una partida no cambia de proyecto';
  end if;
  return new;
end;
$$;

create trigger partida_antes
  before insert or update or delete on public.partidas
  for each row execute function interno.partida_antes();

create or replace function interno.partida_monto_antes()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  select proyecto_id into new.proyecto_id from public.partidas where id = new.partida_id;
  new.actualizado_en := now();
  return new;
end;
$$;

create trigger partida_monto_antes
  before insert or update on public.partida_montos
  for each row execute function interno.partida_monto_antes();

-- presupuestos.monto_usd = total de materiales de las partidas.
create or replace function interno.sincronizar_presupuesto()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_proyecto uuid := coalesce(new.proyecto_id, old.proyecto_id);
begin
  insert into public.presupuestos (proyecto_id, monto_usd, actualizado_en)
  values (v_proyecto,
          (select coalesce(sum(materiales_usd), 0) from public.partida_montos where proyecto_id = v_proyecto),
          now())
  on conflict (proyecto_id) do update
    set monto_usd = excluded.monto_usd, actualizado_en = excluded.actualizado_en;
  return null;
end;
$$;

create trigger sincronizar_presupuesto
  after insert or update or delete on public.partida_montos
  for each row execute function interno.sincronizar_presupuesto();

-- La partida de una requisición o compra urgente debe ser del mismo proyecto.
create or replace function interno.partida_del_proyecto()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if new.partida_id is not null
     and not exists (select 1 from public.partidas where id = new.partida_id and proyecto_id = new.proyecto_id) then
    raise exception 'La partida no es de este proyecto';
  end if;
  return new;
end;
$$;

create trigger partida_del_proyecto
  before insert or update of partida_id on public.requisiciones
  for each row execute function interno.partida_del_proyecto();
create trigger partida_del_proyecto
  before insert or update of partida_id on public.compras_urgentes
  for each row execute function interno.partida_del_proyecto();
create trigger partida_del_proyecto
  before insert or update of partida_id on public.movimiento_partida
  for each row execute function interno.partida_del_proyecto();

-- Seguridad
alter table public.partidas enable row level security;
alter table public.partida_montos enable row level security;
alter table public.movimiento_partida enable row level security;
revoke all on public.partidas, public.partida_montos, public.movimiento_partida from anon, authenticated;
grant select on public.partidas, public.partida_montos, public.movimiento_partida to authenticated;
grant insert (proyecto_id, codigo, nombre) on public.partidas to authenticated;
grant update (codigo, nombre) on public.partidas to authenticated;
grant delete on public.partidas to authenticated;
-- proyecto_id se puede enviar, pero el trigger lo reemplaza por el de la partida.
grant insert (partida_id, proyecto_id, materiales_usd, mano_obra_usd, indirectos_usd) on public.partida_montos to authenticated;
grant update (materiales_usd, mano_obra_usd, indirectos_usd) on public.partida_montos to authenticated;
-- La partida de una requisición la elige quien la crea mientras está en borrador.
grant insert (partida_id) on public.requisiciones to authenticated;
grant update (partida_id) on public.requisiciones to authenticated;

create policy partidas_leer on public.partidas for select to authenticated
  using (proyecto_id in (select interno.mis_proyectos()));
create policy partidas_crear on public.partidas for insert to authenticated
  with check (interno.edita_presupuesto(proyecto_id));
create policy partidas_editar on public.partidas for update to authenticated
  using (interno.edita_presupuesto(proyecto_id)) with check (interno.edita_presupuesto(proyecto_id));
create policy partidas_borrar on public.partidas for delete to authenticated
  using (interno.edita_presupuesto(proyecto_id));

create policy partida_montos_leer on public.partida_montos for select to authenticated
  using (proyecto_id in (select interno.mis_proyectos_costos()));
create policy partida_montos_crear on public.partida_montos for insert to authenticated
  with check (interno.edita_presupuesto((select p.proyecto_id from public.partidas p where p.id = partida_id)));
create policy partida_montos_editar on public.partida_montos for update to authenticated
  using (interno.edita_presupuesto(proyecto_id)) with check (interno.edita_presupuesto(proyecto_id));

create policy movimiento_partida_leer on public.movimiento_partida for select to authenticated
  using (proyecto_id in (select interno.mis_proyectos()));

do $$
declare
  t text;
begin
  foreach t in array array['partidas', 'partida_montos', 'movimiento_partida'] loop
    execute format('create trigger auditar after insert or update or delete on public.%I
                      for each row execute function interno.auditar()', t);
  end loop;
end;
$$;

-- -----------------------------------------------------------------------------
-- Cambiar la partida de una requisición, compra urgente o entrada
-- -----------------------------------------------------------------------------
-- p_tipo: 'requisicion' | 'compra_urgente' | 'movimiento'. p_partida null = sin partida.
-- Pueden: administrador, gerente o Compras del proyecto activo.
create or replace function public.asignar_partida(p_tipo text, p_id uuid, p_partida uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_proyecto uuid;
  v_tipo_mov public.tipo_movimiento;
begin
  if p_tipo = 'requisicion' then
    select proyecto_id into v_proyecto from public.requisiciones where id = p_id for update;
  elsif p_tipo = 'compra_urgente' then
    select proyecto_id into v_proyecto from public.compras_urgentes where id = p_id for update;
  elsif p_tipo = 'movimiento' then
    select proyecto_id, tipo into v_proyecto, v_tipo_mov from public.movimientos where id = p_id;
    perform interno.exigir(v_tipo_mov is null or v_tipo_mov in ('entrada', 'compra_urgente'),
      'Solo las entradas y compras urgentes llevan partida');
  else
    raise exception 'Tipo no válido: %', p_tipo;
  end if;
  perform interno.exigir(v_proyecto is not null, 'No existe el registro');
  perform interno.exigir_proyecto_activo(v_proyecto);
  perform interno.exigir(
    interno.es_admin() or interno.tiene_rol(v_proyecto, array['gerente', 'compras']::public.rol_proyecto[]),
    'Solo el administrador, el gerente o Compras cambian la partida', '42501');
  perform interno.exigir(
    p_partida is null or exists (select 1 from public.partidas where id = p_partida and proyecto_id = v_proyecto),
    'La partida no es de este proyecto');

  if p_tipo = 'requisicion' then
    update public.requisiciones set partida_id = p_partida where id = p_id;
  elsif p_tipo = 'compra_urgente' then
    update public.compras_urgentes set partida_id = p_partida where id = p_id;
  elsif p_partida is null then
    delete from public.movimiento_partida where movimiento_id = p_id;
  else
    insert into public.movimiento_partida (movimiento_id, proyecto_id, partida_id)
    values (p_id, v_proyecto, p_partida)
    on conflict (movimiento_id) do update
      set partida_id = excluded.partida_id, asignado_por = auth.uid(), asignado_en = now();
  end if;
end;
$$;

-- -----------------------------------------------------------------------------
-- Estado de cada partida (solo quien ve costos)
-- -----------------------------------------------------------------------------
-- Una fila por partida y, si hay montos sin partida, una fila con partida_id nulo.
create or replace function public.estado_partidas(p_proyecto uuid)
returns table (
  partida_id uuid, codigo text, nombre text,
  materiales_usd numeric, mano_obra_usd numeric, indirectos_usd numeric,
  ejecutado_usd numeric, comprometido_usd numeric, lineas_sin_precio integer)
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform interno.exigir(interno.puede_ver_costos(p_proyecto), 'Necesitas el permiso «ver costos» en este proyecto', '42501');

  return query
  with movs as (
    -- Entradas y compras urgentes, y las reversiones de ellas (restan).
    select m.id, coalesce(o.id, m.id) as origen_id
    from public.movimientos m
    left join public.movimientos o on o.id = m.movimiento_revertido_id
    where m.proyecto_id = p_proyecto
      and (m.tipo in ('entrada', 'compra_urgente')
           or (m.tipo = 'reversion' and o.tipo in ('entrada', 'compra_urgente')))
  ), movs_partida as (
    select movs.id, coalesce(mp.partida_id, r.partida_id, cu.partida_id) as partida_id
    from movs
    join public.movimientos o on o.id = movs.origen_id
    left join public.movimiento_partida mp on mp.movimiento_id = o.id
    left join public.requisiciones r on r.id = o.requisicion_id
    left join public.compras_urgentes cu on cu.id = o.compra_urgente_id
  ), ejecutado as (
    select mp.partida_id, sum(c.valor) as total
    from movs_partida mp
    join public.movimiento_lineas l on l.movimiento_id = mp.id
    join public.movimiento_lineas_costo c on c.linea_id = l.id
    group by mp.partida_id
  ), comprometido_req as (
    select r.partida_id,
           sum(greatest(interno.pendiente_linea_requisicion(rl.id), 0) * rp.precio_unitario_base) as total
    from public.requisiciones r
    join public.requisicion_lineas rl on rl.requisicion_id = r.id
    join public.requisicion_precios rp on rp.linea_id = rl.id
    where r.proyecto_id = p_proyecto and r.estado = 'comprada'
    group by r.partida_id
  ), sin_precio as (
    select r.partida_id, count(*)::integer as n
    from public.requisiciones r
    join public.requisicion_lineas rl on rl.requisicion_id = r.id
    left join public.requisicion_precios rp on rp.linea_id = rl.id
    where r.proyecto_id = p_proyecto and r.estado in ('aprobada', 'comprada') and rp.linea_id is null
    group by r.partida_id
  ), comprometido_cu as (
    select cu.partida_id, sum(cu.total_usd) as total
    from public.compras_urgentes cu
    where cu.proyecto_id = p_proyecto and cu.estado = 'pendiente'
    group by cu.partida_id
  ), claves as (
    select p.id as partida_id from public.partidas p where p.proyecto_id = p_proyecto
    union all
    select null::uuid
  )
  select
    k.partida_id,
    p.codigo,
    coalesce(p.nombre, 'Sin partida'),
    coalesce(pm.materiales_usd, 0),
    coalesce(pm.mano_obra_usd, 0),
    coalesce(pm.indirectos_usd, 0),
    round(coalesce(e.total, 0), 2),
    round(coalesce(cr.total, 0) + coalesce(cc.total, 0), 2),
    coalesce(sp.n, 0)
  from claves k
  left join public.partidas p on p.id = k.partida_id
  left join public.partida_montos pm on pm.partida_id = k.partida_id
  left join ejecutado e on e.partida_id is not distinct from k.partida_id
  left join comprometido_req cr on cr.partida_id is not distinct from k.partida_id
  left join comprometido_cu cc on cc.partida_id is not distinct from k.partida_id
  left join sin_precio sp on sp.partida_id is not distinct from k.partida_id
  where k.partida_id is not null
     or coalesce(e.total, 0) <> 0 or coalesce(cr.total, 0) <> 0 or coalesce(cc.total, 0) <> 0 or coalesce(sp.n, 0) <> 0
  order by k.partida_id is null, p.codigo nulls last, p.nombre;
end;
$$;

revoke all on function public.asignar_partida(text, uuid, uuid) from public, anon;
revoke all on function public.estado_partidas(uuid) from public, anon;
grant execute on function public.asignar_partida(text, uuid, uuid) to authenticated;
grant execute on function public.estado_partidas(uuid) to authenticated;

-- -----------------------------------------------------------------------------
-- Partida por defecto: si el proyecto tiene UNA sola partida (presupuesto sin
-- dividir), lo nuevo queda en ella sin que nadie tenga que elegirla.
-- -----------------------------------------------------------------------------
create or replace function interno.partida_unica(p_proyecto uuid)
returns uuid
language sql stable security definer set search_path = ''
as $$
  select min(id::text)::uuid from public.partidas where proyecto_id = p_proyecto
  having count(*) = 1
$$;

create or replace function interno.partida_por_defecto()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.partida_id is null then
    new.partida_id := interno.partida_unica(new.proyecto_id);
  end if;
  return new;
end;
$$;

create trigger partida_por_defecto
  before insert on public.requisiciones
  for each row execute function interno.partida_por_defecto();
create trigger partida_por_defecto
  before insert on public.compras_urgentes
  for each row execute function interno.partida_por_defecto();

-- Entradas sin requisición: se guardan en movimiento_partida.
create or replace function interno.partida_entrada_por_defecto()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_partida uuid;
begin
  if new.tipo = 'entrada' and new.requisicion_id is null then
    v_partida := interno.partida_unica(new.proyecto_id);
    if v_partida is not null then
      insert into public.movimiento_partida (movimiento_id, proyecto_id, partida_id, asignado_por)
      values (new.id, new.proyecto_id, v_partida, new.registrado_por);
    end if;
  end if;
  return null;
end;
$$;

create trigger partida_entrada_por_defecto
  after insert on public.movimientos
  for each row execute function interno.partida_entrada_por_defecto();

-- -----------------------------------------------------------------------------
-- Presupuestos que ya existían: pasan a una partida «General» de materiales.
-- -----------------------------------------------------------------------------
insert into public.partidas (proyecto_id, codigo, nombre, creado_por)
select pr.proyecto_id, '1', 'General', null
from public.presupuestos pr
where not exists (select 1 from public.partidas p where p.proyecto_id = pr.proyecto_id);

insert into public.partida_montos (partida_id, proyecto_id, materiales_usd)
select p.id, p.proyecto_id, pr.monto_usd
from public.partidas p
join public.presupuestos pr on pr.proyecto_id = p.proyecto_id
where p.nombre = 'General'
  and not exists (select 1 from public.partida_montos m where m.partida_id = p.id);

-- Requisiciones y compras urgentes de esos proyectos quedan en «General».
update public.requisiciones r set partida_id = p.id
from public.partidas p
where p.proyecto_id = r.proyecto_id and p.nombre = 'General' and r.partida_id is null;
update public.compras_urgentes c set partida_id = p.id
from public.partidas p
where p.proyecto_id = c.proyecto_id and p.nombre = 'General' and c.partida_id is null;

-- Entradas sin requisición que ya existían en esos proyectos.
insert into public.movimiento_partida (movimiento_id, proyecto_id, partida_id, asignado_por)
select m.id, m.proyecto_id, p.id, m.registrado_por
from public.movimientos m
join public.partidas p on p.proyecto_id = m.proyecto_id and p.nombre = 'General'
where m.tipo = 'entrada' and m.requisicion_id is null
  and not exists (select 1 from public.movimiento_partida x where x.movimiento_id = m.id);
