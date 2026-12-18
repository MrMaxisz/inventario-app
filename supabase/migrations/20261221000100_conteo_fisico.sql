-- Conteo físico guiado.
--
-- Flujo:
--   1. Bodega (bodeguero, residente o admin) inicia un conteo de toda la bodega o de
--      algunas categorías. Solo hay un conteo en curso por obra.
--   2. Cada material se cuenta "a ciegas" (la app no muestra lo que dice el sistema).
--      Al guardar una cantidad se anota también el saldo de ese momento, así una salida
--      registrada mientras se cuenta no descuadra el conteo.
--   3. Quien tiene el permiso "ajustes" aplica el conteo: un solo movimiento de ajuste
--      con la diferencia de cada material contado (contado − saldo al contar).
--      Los materiales sin contar no se tocan.
--   4. Mientras no se aplique, se puede cancelar con motivo.

create type public.estado_conteo as enum ('en_curso', 'aplicado', 'cancelado');

create table public.conteos (
  id uuid primary key default gen_random_uuid(),
  numero integer generated always as identity,
  proyecto_id uuid not null references public.proyectos (id),
  estado public.estado_conteo not null default 'en_curso',
  categorias text[],                       -- null = toda la bodega
  notas text,
  iniciado_por uuid not null default auth.uid() references public.perfiles (id),
  iniciado_en timestamptz not null default now(),
  aplicado_por uuid references public.perfiles (id),
  aplicado_en timestamptz,
  motivo text,                             -- motivo del ajuste al aplicar
  movimiento_id uuid unique references public.movimientos (id),
  cancelado_por uuid references public.perfiles (id),
  cancelado_en timestamptz,
  motivo_cancelacion text,
  constraint conteo_aplicado check ((estado = 'aplicado') = (aplicado_en is not null)),
  constraint conteo_cancelado check ((estado = 'cancelado') = (cancelado_en is not null))
);
create unique index conteos_uno_en_curso on public.conteos (proyecto_id) where estado = 'en_curso';
create index conteos_proyecto_idx on public.conteos (proyecto_id, iniciado_en desc);

create table public.conteo_lineas (
  id uuid primary key default gen_random_uuid(),
  conteo_id uuid not null references public.conteos (id),
  proyecto_id uuid not null references public.proyectos (id),
  material_id uuid not null references public.materiales (id),
  esperado_inicio numeric(14,4) not null,  -- saldo al iniciar el conteo
  contado numeric(14,4) check (contado >= 0),           -- en unidad base
  esperado_al_contar numeric(14,4),        -- saldo cuando se anotó lo contado
  diferencia numeric(14,4) generated always as (contado - esperado_al_contar) stored,
  contado_por uuid references public.perfiles (id),
  contado_en timestamptz,
  nota text,
  agregado boolean not null default false, -- no estaba en la lista: se encontró al contar
  unique (conteo_id, material_id),
  constraint linea_contada check ((contado is null) = (contado_en is null) and (contado is null) = (esperado_al_contar is null))
);
create index conteo_lineas_conteo_idx on public.conteo_lineas (conteo_id);

create trigger auditar after insert or update or delete on public.conteos
  for each row execute function interno.auditar();
create trigger auditar after insert or update or delete on public.conteo_lineas
  for each row execute function interno.auditar();

alter table public.conteos enable row level security;
alter table public.conteo_lineas enable row level security;
revoke all on public.conteos, public.conteo_lineas from public, anon, authenticated;
grant select on public.conteos, public.conteo_lineas to authenticated;

-- Lo ve quien es del proyecto (menos transporte). Solo se escribe con las funciones.
create policy conteos_leer on public.conteos for select to authenticated
  using (
    interno.es_admin()
    or (proyecto_id in (select interno.mis_proyectos())
        and not interno.tiene_rol(proyecto_id, array['transporte']::public.rol_proyecto[])));
create policy conteo_lineas_leer on public.conteo_lineas for select to authenticated
  using (conteo_id in (select id from public.conteos));

-- ------------------------------------------------------------------ ayudas

create function interno.exigir_bodega(p_proyecto uuid)
returns void
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform interno.exigir(
    interno.es_admin() or interno.tiene_rol(p_proyecto, array['bodeguero', 'residente']::public.rol_proyecto[]),
    'Solo el bodeguero o el residente hacen el conteo', '42501');
end;
$$;
revoke all on function interno.exigir_bodega(uuid) from public, anon, authenticated;

-- Conteo en curso, bloqueado, con proyecto activo y permiso de bodega.
create function interno.conteo_en_curso(p_conteo uuid)
returns public.conteos
language plpgsql security definer set search_path = ''
as $$
declare
  v_c public.conteos;
begin
  select * into v_c from public.conteos where id = p_conteo for update;
  perform interno.exigir(v_c.id is not null, 'El conteo no existe');
  perform interno.exigir_proyecto_activo(v_c.proyecto_id);
  perform interno.exigir(v_c.estado = 'en_curso',
    format('El conteo CF-%s ya está %s', lpad(v_c.numero::text, 4, '0'),
           case v_c.estado when 'aplicado' then 'aplicado' else 'cancelado' end));
  return v_c;
end;
$$;
revoke all on function interno.conteo_en_curso(uuid) from public, anon, authenticated;

-- ------------------------------------------------------------------ iniciar

-- Categorías de los materiales que se han movido en la obra, para elegir el alcance.
create function public.categorias_para_conteo(p_proyecto uuid)
returns table (categoria text, materiales integer)
language plpgsql security definer set search_path = ''
as $$
begin
  perform interno.exigir_proyecto_activo(p_proyecto);
  perform interno.exigir_bodega(p_proyecto);
  return query
    select m.categoria, count(*)::integer
    from public.saldos s join public.materiales m on m.id = s.material_id
    where s.proyecto_id = p_proyecto and m.activo
    group by m.categoria
    order by m.categoria;
end;
$$;
revoke all on function public.categorias_para_conteo(uuid) from public, anon;
grant execute on function public.categorias_para_conteo(uuid) to authenticated;

-- La lista sale de los materiales que alguna vez tuvieron saldo en la obra
-- (también los que hoy están en cero: ahí aparece lo que no se registró).
create function public.iniciar_conteo(
  p_proyecto uuid, p_categorias text[] default null, p_notas text default null)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_id uuid;
  v_cats text[];
begin
  perform interno.exigir_proyecto_activo(p_proyecto);
  perform interno.exigir_bodega(p_proyecto);
  -- Una lista vacía de categorías es lo mismo que toda la bodega.
  v_cats := case when p_categorias is null or cardinality(p_categorias) = 0 then null else p_categorias end;

  -- Bloquea la obra para que dos personas no inicien dos conteos a la vez.
  perform 1 from public.proyectos where id = p_proyecto for update;
  perform interno.exigir(
    not exists (select 1 from public.conteos where proyecto_id = p_proyecto and estado = 'en_curso'),
    'Ya hay un conteo en curso en esta obra. Termínalo o cancélalo antes de iniciar otro.');

  insert into public.conteos (proyecto_id, categorias, notas)
  values (p_proyecto, v_cats, nullif(trim(p_notas), ''))
  returning id into v_id;

  insert into public.conteo_lineas (conteo_id, proyecto_id, material_id, esperado_inicio)
  select v_id, p_proyecto, s.material_id, s.cantidad
  from public.saldos s join public.materiales m on m.id = s.material_id
  where s.proyecto_id = p_proyecto and m.activo
    and (v_cats is null or m.categoria = any (v_cats));

  return v_id;
end;
$$;
revoke all on function public.iniciar_conteo(uuid, text[], text) from public, anon;
grant execute on function public.iniciar_conteo(uuid, text[], text) to authenticated;

-- ------------------------------------------------------------------ contar

-- Material que no estaba en la lista y se encontró en la bodega.
create function public.agregar_a_conteo(p_conteo uuid, p_material uuid)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_c public.conteos;
  v_id uuid;
  v_saldo numeric;
begin
  v_c := interno.conteo_en_curso(p_conteo);
  perform interno.exigir_bodega(v_c.proyecto_id);
  perform interno.exigir(exists (select 1 from public.materiales where id = p_material and activo),
    'El material no existe o está desactivado');
  select id into v_id from public.conteo_lineas where conteo_id = p_conteo and material_id = p_material;
  if v_id is not null then
    return v_id;  -- ya estaba: no se repite
  end if;
  select coalesce((select cantidad from public.saldos
                   where proyecto_id = v_c.proyecto_id and material_id = p_material), 0) into v_saldo;
  insert into public.conteo_lineas (conteo_id, proyecto_id, material_id, esperado_inicio, agregado)
  values (p_conteo, v_c.proyecto_id, p_material, v_saldo, true)
  returning id into v_id;
  return v_id;
end;
$$;
revoke all on function public.agregar_a_conteo(uuid, uuid) from public, anon;
grant execute on function public.agregar_a_conteo(uuid, uuid) to authenticated;

-- Anota lo contado de un material (o lo borra con p_cantidad null).
-- p_unidad permite contar en una unidad alterna (rollo, caja…); se guarda en unidad base.
create function public.contar_material(
  p_linea uuid, p_cantidad numeric, p_unidad text default null, p_nota text default null)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_l public.conteo_lineas;
  v_c public.conteos;
  v_factor numeric;
  v_saldo numeric;
begin
  select * into v_l from public.conteo_lineas where id = p_linea;
  perform interno.exigir(v_l.id is not null, 'El material no está en el conteo');
  v_c := interno.conteo_en_curso(v_l.conteo_id);
  perform interno.exigir_bodega(v_c.proyecto_id);

  if p_cantidad is null then
    update public.conteo_lineas
    set contado = null, esperado_al_contar = null, contado_por = null, contado_en = null,
        nota = nullif(trim(p_nota), '')
    where id = p_linea;
    return;
  end if;

  perform interno.exigir(p_cantidad >= 0, 'La cantidad contada no puede ser negativa');
  v_factor := case when p_unidad is null then 1 else interno.factor(v_l.material_id, p_unidad) end;
  select coalesce((select cantidad from public.saldos
                   where proyecto_id = v_l.proyecto_id and material_id = v_l.material_id), 0) into v_saldo;

  update public.conteo_lineas
  set contado = round(p_cantidad * v_factor, 4),
      esperado_al_contar = v_saldo,
      contado_por = auth.uid(),
      contado_en = now(),
      nota = nullif(trim(p_nota), '')
  where id = p_linea;
end;
$$;
revoke all on function public.contar_material(uuid, numeric, text, text) from public, anon;
grant execute on function public.contar_material(uuid, numeric, text, text) to authenticated;

-- ------------------------------------------------------------------ aplicar

-- Un solo ajuste con las diferencias. Exige el permiso "ajustes" (o admin) y motivo.
create function public.aplicar_conteo(p_conteo uuid, p_motivo text)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_c public.conteos;
  v_mov uuid;
  v_l record;
  v_costo numeric;
  v_n integer;
begin
  v_c := interno.conteo_en_curso(p_conteo);
  perform interno.exigir(interno.es_admin() or interno.tiene_permiso(v_c.proyecto_id, 'ajustes'),
    'Aplicar el conteo es un ajuste: necesitas el permiso de hacer ajustes en este proyecto', '42501');
  perform interno.exigir(nullif(trim(p_motivo), '') is not null, 'Escribe el motivo del ajuste');
  select count(*) into v_n from public.conteo_lineas where conteo_id = p_conteo and contado is not null;
  perform interno.exigir(v_n > 0, 'No hay ningún material contado');

  if exists (select 1 from public.conteo_lineas where conteo_id = p_conteo and diferencia <> 0) then
    insert into public.movimientos (proyecto_id, tipo, registrado_por, motivo, notas)
    values (v_c.proyecto_id, 'ajuste', auth.uid(),
            format('Conteo físico CF-%s: %s', lpad(v_c.numero::text, 4, '0'), trim(p_motivo)),
            v_c.notas)
    returning id into v_mov;

    for v_l in
      select cl.material_id, cl.diferencia, m.unidad_base, m.descripcion
      from public.conteo_lineas cl join public.materiales m on m.id = cl.material_id
      where cl.conteo_id = p_conteo and cl.diferencia <> 0
      order by cl.material_id
    loop
      begin
        v_costo := interno.aplicar_linea(v_c.proyecto_id, v_l.material_id, v_l.diferencia, null);
      exception when sqlstate 'P0001' then
        -- Salió más material después de contarlo de lo que el conteo resta.
        raise exception using errcode = 'P0001',
          message = format('No se puede aplicar la diferencia de %s: después de contarlo salió material y ya no alcanza. Vuelve a contarlo.', v_l.descripcion);
      end;
      perform interno.insertar_linea(v_mov, v_c.proyecto_id, v_l.material_id, abs(v_l.diferencia),
                                     v_l.unidad_base, 1, v_l.diferencia, v_costo, false, null);
    end loop;
  end if;

  update public.conteos
  set estado = 'aplicado', aplicado_por = auth.uid(), aplicado_en = now(),
      motivo = trim(p_motivo), movimiento_id = v_mov
  where id = p_conteo;

  return v_mov;
end;
$$;
revoke all on function public.aplicar_conteo(uuid, text) from public, anon;
grant execute on function public.aplicar_conteo(uuid, text) to authenticated;

-- ------------------------------------------------------------------ cancelar

create function public.cancelar_conteo(p_conteo uuid, p_motivo text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_c public.conteos;
begin
  v_c := interno.conteo_en_curso(p_conteo);
  perform interno.exigir(
    interno.es_admin()
    or interno.tiene_rol(v_c.proyecto_id, array['bodeguero', 'residente']::public.rol_proyecto[])
    or interno.tiene_permiso(v_c.proyecto_id, 'ajustes'),
    'Solo bodega o quien hace ajustes cancela un conteo', '42501');
  perform interno.exigir(nullif(trim(p_motivo), '') is not null, 'Escribe por qué se cancela');
  update public.conteos
  set estado = 'cancelado', cancelado_por = auth.uid(), cancelado_en = now(),
      motivo_cancelacion = trim(p_motivo)
  where id = p_conteo;
end;
$$;
revoke all on function public.cancelar_conteo(uuid, text) from public, anon;
grant execute on function public.cancelar_conteo(uuid, text) to authenticated;

-- ------------------------------------------------------------------ revertir

-- El ajuste de un conteo no se revierte: dejaría el conteo «aplicado» sin efecto.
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
  perform interno.exigir(
    not exists (select 1 from public.conteos where movimiento_id = p_movimiento),
    'Este ajuste viene de un conteo físico y no se revierte. Si algo quedó mal, haz otro conteo o registra un ajuste.');
  return interno.revertir(p_movimiento, p_motivo);
end;
$$;

-- ------------------------------------------------------------------ archivar

-- Una obra con un conteo en curso no se archiva.
create function interno.sin_conteo_en_curso()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.estado = 'archivado' and old.estado is distinct from 'archivado'
     and exists (select 1 from public.conteos where proyecto_id = new.id and estado = 'en_curso') then
    raise exception 'Hay un conteo físico en curso en esta obra. Aplícalo o cancélalo antes de archivar.';
  end if;
  return new;
end;
$$;
create trigger sin_conteo_en_curso before update of estado on public.proyectos
  for each row execute function interno.sin_conteo_en_curso();

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.conteos;
    alter publication supabase_realtime add table public.conteo_lineas;
  end if;
end;
$$;
