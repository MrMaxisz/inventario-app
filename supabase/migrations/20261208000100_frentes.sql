-- Fase 4 · Niveles y frentes por proyecto.
create table public.frentes (
  id uuid primary key default gen_random_uuid(),
  proyecto_id uuid not null references public.proyectos (id),
  nombre text not null check (length(trim(nombre)) > 0),
  tipo text not null default 'nivel' check (tipo in ('nivel', 'frente', 'area', 'otro')),
  orden integer not null default 0,
  activo boolean not null default true,
  creado_en timestamptz not null default now(),
  creado_por uuid references public.perfiles (id) default auth.uid()
);
create index frentes_proyecto_idx on public.frentes (proyecto_id);
create unique index frentes_nombre_unico on public.frentes (proyecto_id, lower(nombre));

alter table public.requisicion_lineas add column frente_id uuid references public.frentes (id);
alter table public.movimientos add column frente_id uuid references public.frentes (id);
create index requisicion_lineas_frente_idx on public.requisicion_lineas (frente_id) where frente_id is not null;
create index movimientos_frente_idx on public.movimientos (frente_id) where frente_id is not null;

create function interno.edita_frentes(p_proyecto uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.proyectos where id = p_proyecto and estado = 'activo')
         and (interno.es_admin() or interno.tiene_rol(p_proyecto, array['gerente', 'residente']::public.rol_proyecto[]))
$$;

create function interno.frente_antes()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    if exists (select 1 from public.requisicion_lineas where frente_id = old.id)
       or exists (select 1 from public.movimientos where frente_id = old.id) then
      raise exception 'No se puede borrar el frente «%» porque ya se usó. Desactívalo para conservar su historial.', old.nombre;
    end if;
    return old;
  end if;

  new.nombre := trim(regexp_replace(coalesce(new.nombre, ''), '\s+', ' ', 'g'));
  if new.nombre = '' then
    raise exception 'Escribe el nombre del frente';
  end if;
  if tg_op = 'UPDATE' and new.proyecto_id <> old.proyecto_id then
    raise exception 'Un frente no cambia de proyecto';
  end if;
  return new;
end;
$$;

create trigger frente_antes
  before insert or update or delete on public.frentes
  for each row execute function interno.frente_antes();

create function interno.frente_del_proyecto()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_proyecto uuid;
begin
  if tg_table_name = 'requisicion_lineas' then
    -- El proyecto se toma del encabezado, antes de que preparar_linea lo copie a la línea.
    select proyecto_id into v_proyecto from public.requisiciones where id = new.requisicion_id;
  else
    v_proyecto := new.proyecto_id;
    if new.tipo = 'reversion' then
      select frente_id into new.frente_id from public.movimientos
      where id = new.movimiento_revertido_id and proyecto_id = v_proyecto;
    end if;
  end if;

  if new.frente_id is not null and not exists (
    select 1 from public.frentes where id = new.frente_id and proyecto_id = v_proyecto
  ) then
    raise exception 'El frente no es de este proyecto';
  end if;
  return new;
end;
$$;

create trigger frente_del_proyecto
  before insert or update of frente_id, requisicion_id on public.requisicion_lineas
  for each row execute function interno.frente_del_proyecto();
create trigger frente_del_proyecto
  before insert on public.movimientos
  for each row execute function interno.frente_del_proyecto();

alter table public.frentes enable row level security;
revoke all on public.frentes from anon, authenticated;
grant select, delete on public.frentes to authenticated;
grant insert (proyecto_id, nombre, tipo, orden, activo) on public.frentes to authenticated;
grant update (nombre, tipo, orden, activo) on public.frentes to authenticated;
grant insert (frente_id), update (frente_id) on public.requisicion_lineas to authenticated;

create policy frentes_leer on public.frentes for select to authenticated
  using (proyecto_id in (select interno.mis_proyectos()));
create policy frentes_crear on public.frentes for insert to authenticated
  with check (interno.edita_frentes(proyecto_id));
create policy frentes_editar on public.frentes for update to authenticated
  using (interno.edita_frentes(proyecto_id)) with check (interno.edita_frentes(proyecto_id));
create policy frentes_borrar on public.frentes for delete to authenticated
  using (interno.edita_frentes(proyecto_id));

create trigger auditar after insert or update or delete on public.frentes
  for each row execute function interno.auditar();

-- Se reemplazan las firmas para que los argumentos opcionales no creen sobrecargas.
drop function public.registrar_salida(uuid, jsonb, text, uuid, text, text, text);
drop function public.registrar_devolucion(uuid, jsonb, text, uuid, text, text);
drop function interno.registrar_movimiento(public.tipo_movimiento, uuid, jsonb, uuid, text, text, text, text, text);

create or replace function interno.registrar_movimiento(
  p_tipo public.tipo_movimiento, p_proyecto uuid, p_lineas jsonb,
  p_persona_usuario uuid, p_persona_nombre text, p_destino text,
  p_ubicacion text, p_motivo text, p_notas text, p_frente uuid default null)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_mov uuid;
  v_l jsonb;
  v_material uuid;
  v_cant numeric;
  v_signo integer;
  v_factor numeric;
  v_delta numeric;
  v_costo numeric;
begin
  perform interno.validar_lineas(p_lineas);

  insert into public.movimientos
    (proyecto_id, tipo, registrado_por, persona_usuario_id, persona_nombre,
     destino, ubicacion_obra, motivo, notas, frente_id)
  values
    (p_proyecto, p_tipo, auth.uid(), p_persona_usuario, nullif(trim(p_persona_nombre), ''),
     nullif(trim(p_destino), ''), nullif(trim(p_ubicacion), ''), nullif(trim(p_motivo), ''), p_notas, p_frente)
  returning id into v_mov;

  for v_l in
    select value from jsonb_array_elements(p_lineas) order by value ->> 'material_id'
  loop
    v_material := (v_l ->> 'material_id')::uuid;
    v_cant := (v_l ->> 'cantidad')::numeric;
    if p_tipo = 'ajuste' then
      perform interno.exigir(v_cant is not null and v_cant <> 0, 'La cantidad del ajuste no puede ser cero');
      v_signo := sign(v_cant)::integer;
      v_cant := abs(v_cant);
    else
      perform interno.exigir(v_cant > 0, 'Las cantidades deben ser mayores que cero');
      v_signo := case when p_tipo in ('salida', 'traslado') then -1 else 1 end;
    end if;
    v_factor := interno.factor(v_material, v_l ->> 'unidad');
    v_delta := v_signo * round(v_cant * v_factor, 4);
    v_costo := interno.aplicar_linea(p_proyecto, v_material, v_delta, null);
    perform interno.insertar_linea(v_mov, p_proyecto, v_material, v_cant, v_l ->> 'unidad',
                                   v_factor, v_delta, v_costo, false, null);
  end loop;

  return v_mov;
end;
$$;

create or replace function public.registrar_salida(
  p_proyecto uuid,
  p_lineas jsonb,
  p_destino text,                       -- para qué
  p_persona_usuario uuid default null,  -- quien retira (si tiene usuario)
  p_persona_nombre text default null,   -- quien retira (si no tiene usuario)
  p_ubicacion_obra text default null,
  p_notas text default null,
  p_frente uuid default null)
returns uuid
language plpgsql security definer set search_path = ''
as $$
begin
  perform interno.exigir_proyecto_activo(p_proyecto);
  perform interno.exigir(
    interno.es_admin() or interno.tiene_rol(p_proyecto, array['bodeguero', 'residente']::public.rol_proyecto[]),
    'Solo el bodeguero o el residente registran salidas', '42501');
  return interno.registrar_movimiento('salida', p_proyecto, p_lineas, p_persona_usuario, p_persona_nombre,
                                      p_destino, p_ubicacion_obra, null, p_notas, p_frente);
end;
$$;

create or replace function public.registrar_devolucion(
  p_proyecto uuid,
  p_lineas jsonb,
  p_destino text,                       -- de dónde regresa / por qué
  p_persona_usuario uuid default null,  -- quien devuelve
  p_persona_nombre text default null,
  p_notas text default null,
  p_frente uuid default null)
returns uuid
language plpgsql security definer set search_path = ''
as $$
begin
  perform interno.exigir_proyecto_activo(p_proyecto);
  perform interno.exigir(
    interno.es_admin() or interno.tiene_rol(p_proyecto, array['bodeguero', 'residente']::public.rol_proyecto[]),
    'Solo el bodeguero o el residente registran devoluciones', '42501');
  return interno.registrar_movimiento('devolucion', p_proyecto, p_lineas, p_persona_usuario, p_persona_nombre,
                                      p_destino, null, null, p_notas, p_frente);
end;
$$;

revoke all on function interno.registrar_movimiento(public.tipo_movimiento, uuid, jsonb, uuid, text, text, text, text, text, uuid)
  from public, authenticated;
revoke all on function public.registrar_salida(uuid, jsonb, text, uuid, text, text, text, uuid) from public, anon;
revoke all on function public.registrar_devolucion(uuid, jsonb, text, uuid, text, text, uuid) from public, anon;
grant execute on function public.registrar_salida(uuid, jsonb, text, uuid, text, text, text, uuid) to authenticated;
grant execute on function public.registrar_devolucion(uuid, jsonb, text, uuid, text, text, uuid) to authenticated;

create or replace view public.v_kardex with (security_invoker = true) as
select
  l.linea_id,
  l.movimiento_id,
  l.numero,
  l.proyecto_id,
  l.fecha,
  l.tipo,
  l.concepto,
  l.material_id,
  m.codigo,
  m.descripcion,
  m.unidad_base,
  l.cantidad,
  l.unidad,
  l.delta_base,
  sum(l.delta_base) over (
    partition by l.proyecto_id, l.material_id
    order by l.fecha, l.numero, l.linea_id) as saldo_base,
  mv.registrado_por,
  reg.nombre                              as registrado_por_nombre,
  coalesce(per.nombre, mv.persona_nombre) as persona,
  coalesce(pv.nombre, cu.proveedor_texto) as proveedor,
  mv.documento_tipo,
  mv.documento_numero,
  mv.numero_oc,
  mv.destino,
  mv.ubicacion_obra,
  mv.motivo,
  mv.requiere_revision,
  mv.movimiento_revertido_id,
  mv.comprobante_ruta,
  f.nombre as frente
from public.v_lineas_movimiento l
join public.movimientos mv on mv.id = l.movimiento_id
join public.materiales m on m.id = l.material_id
left join public.perfiles reg on reg.id = mv.registrado_por
left join public.perfiles per on per.id = mv.persona_usuario_id
left join public.proveedores pv on pv.id = mv.proveedor_id
left join public.compras_urgentes cu on cu.id = mv.compra_urgente_id
left join public.frentes f on f.id = mv.frente_id;

create function public.estado_frentes(p_proyecto uuid)
returns table (
  frente_id uuid, frente text, tipo text, orden integer, activo boolean,
  material_id uuid, codigo text, descripcion text, unidad_base text,
  pedido_base numeric, salido_base numeric, pendiente_base numeric)
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform interno.exigir(p_proyecto in (select interno.mis_proyectos()), 'No tienes acceso a este proyecto', '42501');

  return query
  with cantidades as (
    select rl.frente_id, rl.material_id, sum(rl.cantidad_base) as pedido, 0::numeric as salido
    from public.requisiciones r
    join public.requisicion_lineas rl on rl.requisicion_id = r.id
    where r.proyecto_id = p_proyecto and r.estado in ('aprobada', 'comprada', 'recibida')
      and rl.frente_id is not null
    group by rl.frente_id, rl.material_id

    union all

    -- El kardex identifica el concepto original de una reversión y conserva el signo del delta.
    select m.frente_id, l.material_id, 0::numeric, -sum(l.delta_base)
    from public.movimientos m
    join public.v_lineas_movimiento l on l.movimiento_id = m.id
    where m.proyecto_id = p_proyecto and m.frente_id is not null and l.concepto in ('salida', 'devolucion')
    group by m.frente_id, l.material_id
  ), totales as (
    select c.frente_id, c.material_id, sum(c.pedido) as pedido, sum(c.salido) as salido
    from cantidades c
    group by c.frente_id, c.material_id
  )
  select f.id, f.nombre, f.tipo, f.orden, f.activo,
         m.id, m.codigo, m.descripcion, m.unidad_base,
         coalesce(t.pedido, 0), coalesce(t.salido, 0), coalesce(t.pedido - t.salido, 0)
  from public.frentes f
  left join totales t on t.frente_id = f.id
  left join public.materiales m on m.id = t.material_id
  where f.proyecto_id = p_proyecto
  order by f.orden, f.nombre, f.id, m.codigo, m.id;
end;
$$;

revoke all on function public.estado_frentes(uuid) from public, anon;
grant execute on function public.estado_frentes(uuid) to authenticated;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.frentes;
  end if;
end;
$$;
