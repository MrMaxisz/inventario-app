-- =============================================================================
-- Migración 3 de 5 · Funciones que registran movimientos y cambian estados.
-- La app llama estas funciones por RPC (supabase.rpc('registrar_salida', ...)).
-- Cada una corre en una sola transacción: si algo falla, no queda nada a medias.
--
-- Garantía de stock no negativo:
--   1. interno.aplicar_linea bloquea la fila del saldo (SELECT ... FOR UPDATE).
--      Si dos personas despachan a la vez, la segunda espera a que termine la
--      primera y luego ve el saldo real.
--   2. Valida que el saldo no quede negativo y, si quedara, cancela todo.
--   3. La tabla saldos tiene CHECK (cantidad >= 0) como segunda barrera.
--   Las líneas se procesan ordenadas por material para evitar bloqueos cruzados.
--
-- Formato de p_lineas (jsonb), según la función:
--   [{"material_id": "...", "cantidad": 3, "unidad": "rollo",
--     "costo_unitario": 55.00, "requisicion_linea_id": "..."}]
--   costo_unitario es por unidad registrada (p. ej. por rollo) y solo se toma
--   si quien registra puede ver costos.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Piezas internas (no las puede llamar la app)
-- -----------------------------------------------------------------------------
create or replace function interno.validar_lineas(p_lineas jsonb)
returns void
language plpgsql volatile set search_path = ''
as $$
begin
  if p_lineas is null or jsonb_typeof(p_lineas) <> 'array' or jsonb_array_length(p_lineas) = 0 then
    raise exception 'Agrega al menos un material';
  end if;
  if jsonb_array_length(p_lineas) > 200 then
    raise exception 'Máximo 200 materiales por registro';
  end if;
end;
$$;

-- Aplica un cambio de cantidad a un saldo y devuelve el costo unitario usado.
--   p_delta  > 0 suma, < 0 resta (unidad base).
--   p_costo  costo por unidad base; null = usar el costo promedio actual.
create or replace function interno.aplicar_linea(
  p_proyecto uuid, p_material uuid, p_delta numeric, p_costo numeric)
returns numeric
language plpgsql security definer set search_path = ''
as $$
declare
  v_cant numeric;
  v_valor numeric;
  v_prom numeric;
  v_costo numeric;
  v_nueva_cant numeric;
  v_nuevo_valor numeric;
  v_desc text;
  v_unidad text;
begin
  insert into public.saldos (proyecto_id, material_id) values (p_proyecto, p_material)
  on conflict do nothing;
  insert into public.saldos_costo (proyecto_id, material_id) values (p_proyecto, p_material)
  on conflict do nothing;

  select cantidad into v_cant from public.saldos
  where proyecto_id = p_proyecto and material_id = p_material
  for update;
  select valor, costo_promedio into v_valor, v_prom from public.saldos_costo
  where proyecto_id = p_proyecto and material_id = p_material
  for update;

  v_costo := coalesce(p_costo, case when v_cant > 0 then v_valor / v_cant else v_prom end);
  v_nueva_cant := v_cant + p_delta;

  if v_nueva_cant < 0 then
    select descripcion, unidad_base into v_desc, v_unidad from public.materiales where id = p_material;
    raise exception using
      errcode = 'P0001',
      message = format('Stock insuficiente de %s: hay %s %s y se intenta sacar %s %s.',
                       v_desc, trim_scale(v_cant), v_unidad, trim_scale(-p_delta), v_unidad),
      hint = 'stock_insuficiente';
  end if;

  if v_nueva_cant = 0 then
    v_nuevo_valor := 0;
  else
    v_nuevo_valor := greatest(round(v_valor + p_delta * v_costo, 4), 0);
  end if;

  update public.saldos
  set cantidad = v_nueva_cant, actualizado_en = now()
  where proyecto_id = p_proyecto and material_id = p_material;

  update public.saldos_costo
  set valor = v_nuevo_valor,
      costo_promedio = case when v_nueva_cant > 0 then round(v_nuevo_valor / v_nueva_cant, 6)
                            else round(v_costo, 6) end
  where proyecto_id = p_proyecto and material_id = p_material;

  return round(v_costo, 6);
end;
$$;

create or replace function interno.insertar_linea(
  p_movimiento uuid, p_proyecto uuid, p_material uuid, p_cantidad numeric, p_unidad text,
  p_factor numeric, p_delta numeric, p_costo numeric, p_estimado boolean, p_req_linea uuid)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_linea uuid;
begin
  insert into public.movimiento_lineas
    (movimiento_id, proyecto_id, material_id, cantidad, unidad, factor, delta_base, requisicion_linea_id)
  values (p_movimiento, p_proyecto, p_material, p_cantidad, p_unidad, p_factor, p_delta, p_req_linea)
  returning id into v_linea;

  insert into public.movimiento_lineas_costo (linea_id, proyecto_id, costo_unitario_base, valor, costo_estimado)
  values (v_linea, p_proyecto, p_costo, round(p_delta * p_costo, 4), p_estimado);

  return v_linea;
end;
$$;

-- Cantidad que falta recibir de una línea de requisición (unidad base).
create or replace function interno.pendiente_linea_requisicion(p_linea uuid)
returns numeric
language sql stable security definer set search_path = ''
as $$
  select coalesce(rl.cantidad_comprada_base, rl.cantidad_base)
         - coalesce((select sum(ml.delta_base) from public.movimiento_lineas ml
                     where ml.requisicion_linea_id = rl.id), 0)
  from public.requisicion_lineas rl
  where rl.id = p_linea
$$;

-- Movimiento sencillo: salida, traslado, devolución o ajuste, valorizado al costo promedio.
create or replace function interno.registrar_movimiento(
  p_tipo public.tipo_movimiento, p_proyecto uuid, p_lineas jsonb,
  p_persona_usuario uuid, p_persona_nombre text, p_destino text,
  p_ubicacion text, p_motivo text, p_notas text)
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
     destino, ubicacion_obra, motivo, notas)
  values
    (p_proyecto, p_tipo, auth.uid(), p_persona_usuario, nullif(trim(p_persona_nombre), ''),
     nullif(trim(p_destino), ''), nullif(trim(p_ubicacion), ''), nullif(trim(p_motivo), ''), p_notas)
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

-- -----------------------------------------------------------------------------
-- Entradas
-- -----------------------------------------------------------------------------
create or replace function public.registrar_entrada(
  p_proyecto uuid,
  p_proveedor uuid,
  p_documento_tipo public.tipo_documento,
  p_documento_numero text,
  p_comprobante_ruta text,
  p_lineas jsonb,
  p_requisicion uuid default null,
  p_numero_oc text default null,
  p_notas text default null)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_mov uuid;
  v_l jsonb;
  v_material uuid;
  v_cant numeric;
  v_factor numeric;
  v_delta numeric;
  v_costo numeric;
  v_aplicado numeric;
  v_req public.requisiciones;
  v_req_linea uuid;
  v_revision boolean := false;
  v_ver_costos boolean;
begin
  perform interno.exigir_proyecto_activo(p_proyecto);
  perform interno.exigir(
    interno.es_admin() or interno.tiene_rol(p_proyecto, array['bodeguero', 'residente']::public.rol_proyecto[]),
    'Solo el bodeguero o el residente registran entradas', '42501');
  perform interno.validar_lineas(p_lineas);
  perform interno.exigir(p_comprobante_ruta like p_proyecto::text || '/%',
    'Falta la foto de la factura (o no corresponde a este proyecto)');
  v_ver_costos := interno.puede_ver_costos(p_proyecto);

  if p_requisicion is not null then
    select * into v_req from public.requisiciones
    where id = p_requisicion and proyecto_id = p_proyecto
    for update;
    perform interno.exigir(v_req.id is not null, 'La requisición no existe en este proyecto');
    perform interno.exigir(v_req.estado = 'comprada', 'Solo se recibe una requisición en estado "comprada"');
    p_numero_oc := coalesce(nullif(trim(p_numero_oc), ''), v_req.numero_oc);
  end if;

  -- 1.ª pasada: validar y detectar diferencias con la orden de compra.
  for v_l in select value from jsonb_array_elements(p_lineas)
  loop
    v_material := (v_l ->> 'material_id')::uuid;
    v_cant := (v_l ->> 'cantidad')::numeric;
    perform interno.exigir(v_cant > 0, 'Las cantidades deben ser mayores que cero');
    perform interno.exigir(coalesce(nullif(v_l ->> 'costo_unitario', '')::numeric, 0) >= 0, 'El costo no puede ser negativo');
    v_factor := interno.factor(v_material, v_l ->> 'unidad');
    v_req_linea := interno.uuid_o_nulo(v_l ->> 'requisicion_linea_id');
    if v_req_linea is not null then
      perform interno.exigir(p_requisicion is not null, 'Indica la requisición de la orden de compra');
      perform interno.exigir(exists (
          select 1 from public.requisicion_lineas
          where id = v_req_linea and requisicion_id = p_requisicion and material_id = v_material),
        'Una línea no corresponde a la requisición indicada');
      if round(v_cant * v_factor, 4) <> interno.pendiente_linea_requisicion(v_req_linea) then
        v_revision := true;
      end if;
    elsif p_requisicion is not null then
      v_revision := true;  -- material que no venía en la orden de compra
    end if;
  end loop;

  insert into public.movimientos
    (proyecto_id, tipo, registrado_por, proveedor_id, documento_tipo, documento_numero,
     requisicion_id, numero_oc, comprobante_ruta, requiere_revision, notas)
  values
    (p_proyecto, 'entrada', auth.uid(), p_proveedor, p_documento_tipo, nullif(trim(p_documento_numero), ''),
     p_requisicion, nullif(trim(p_numero_oc), ''), p_comprobante_ruta, v_revision, p_notas)
  returning id into v_mov;

  -- 2.ª pasada: aplicar al stock, en orden de material.
  for v_l in
    select value from jsonb_array_elements(p_lineas) order by value ->> 'material_id'
  loop
    v_material := (v_l ->> 'material_id')::uuid;
    v_cant := (v_l ->> 'cantidad')::numeric;
    v_factor := interno.factor(v_material, v_l ->> 'unidad');
    v_delta := round(v_cant * v_factor, 4);
    v_req_linea := interno.uuid_o_nulo(v_l ->> 'requisicion_linea_id');
    v_costo := null;
    if v_req_linea is not null then
      select precio_unitario_base into v_costo from public.requisicion_precios where linea_id = v_req_linea;
    end if;
    if v_ver_costos and nullif(v_l ->> 'costo_unitario', '') is not null then
      v_costo := round((v_l ->> 'costo_unitario')::numeric / v_factor, 6);
    end if;
    v_aplicado := interno.aplicar_linea(p_proyecto, v_material, v_delta, v_costo);
    perform interno.insertar_linea(v_mov, p_proyecto, v_material, v_cant, v_l ->> 'unidad',
                                   v_factor, v_delta, v_aplicado, v_costo is null, v_req_linea);
  end loop;

  -- Si ya no falta nada de la orden de compra, la requisición queda "recibida".
  if p_requisicion is not null and not exists (
    select 1 from public.requisicion_lineas rl
    where rl.requisicion_id = p_requisicion and interno.pendiente_linea_requisicion(rl.id) > 0)
  then
    update public.requisiciones set estado = 'recibida', recibida_en = now() where id = p_requisicion;
  end if;

  return v_mov;
end;
$$;

-- Carga inicial desde la plantilla de Excel (la app lee el archivo y manda las líneas).
create or replace function public.registrar_carga_inicial(
  p_proyecto uuid, p_lineas jsonb, p_notas text default null)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_mov uuid;
  v_l jsonb;
  v_material uuid;
  v_cant numeric;
  v_factor numeric;
  v_delta numeric;
  v_costo numeric;
  v_aplicado numeric;
  v_ver_costos boolean;
begin
  perform interno.exigir_proyecto_activo(p_proyecto);
  perform interno.exigir(
    interno.es_admin()
      or interno.tiene_rol(p_proyecto, array['gerente', 'bodeguero', 'residente']::public.rol_proyecto[]),
    'No tienes permiso para cargar el inventario inicial', '42501');
  perform interno.validar_lineas(p_lineas);
  v_ver_costos := interno.puede_ver_costos(p_proyecto);

  insert into public.movimientos (proyecto_id, tipo, registrado_por, motivo, notas)
  values (p_proyecto, 'carga_inicial', auth.uid(), 'Carga inicial desde plantilla', p_notas)
  returning id into v_mov;

  for v_l in
    select value from jsonb_array_elements(p_lineas) order by value ->> 'material_id'
  loop
    v_material := (v_l ->> 'material_id')::uuid;
    v_cant := (v_l ->> 'cantidad')::numeric;
    perform interno.exigir(v_cant > 0, 'Las cantidades deben ser mayores que cero');
    perform interno.exigir(coalesce(nullif(v_l ->> 'costo_unitario', '')::numeric, 0) >= 0, 'El costo no puede ser negativo');
    v_factor := interno.factor(v_material, v_l ->> 'unidad');
    v_delta := round(v_cant * v_factor, 4);
    v_costo := case when v_ver_costos and nullif(v_l ->> 'costo_unitario', '') is not null
                    then round((v_l ->> 'costo_unitario')::numeric / v_factor, 6) end;
    v_aplicado := interno.aplicar_linea(p_proyecto, v_material, v_delta, v_costo);
    perform interno.insertar_linea(v_mov, p_proyecto, v_material, v_cant, v_l ->> 'unidad',
                                   v_factor, v_delta, v_aplicado, v_costo is null, null);
  end loop;

  return v_mov;
end;
$$;

-- -----------------------------------------------------------------------------
-- Salidas, devoluciones, traslados y ajustes
-- -----------------------------------------------------------------------------
create or replace function public.registrar_salida(
  p_proyecto uuid,
  p_lineas jsonb,
  p_destino text,                       -- para qué
  p_persona_usuario uuid default null,  -- quien retira (si tiene usuario)
  p_persona_nombre text default null,   -- quien retira (si no tiene usuario)
  p_ubicacion_obra text default null,
  p_notas text default null)
returns uuid
language plpgsql security definer set search_path = ''
as $$
begin
  perform interno.exigir_proyecto_activo(p_proyecto);
  perform interno.exigir(
    interno.es_admin() or interno.tiene_rol(p_proyecto, array['bodeguero', 'residente']::public.rol_proyecto[]),
    'Solo el bodeguero o el residente registran salidas', '42501');
  return interno.registrar_movimiento('salida', p_proyecto, p_lineas, p_persona_usuario, p_persona_nombre,
                                      p_destino, p_ubicacion_obra, null, p_notas);
end;
$$;

create or replace function public.registrar_devolucion(
  p_proyecto uuid,
  p_lineas jsonb,
  p_destino text,                       -- de dónde regresa / por qué
  p_persona_usuario uuid default null,  -- quien devuelve
  p_persona_nombre text default null,
  p_notas text default null)
returns uuid
language plpgsql security definer set search_path = ''
as $$
begin
  perform interno.exigir_proyecto_activo(p_proyecto);
  perform interno.exigir(
    interno.es_admin() or interno.tiene_rol(p_proyecto, array['bodeguero', 'residente']::public.rol_proyecto[]),
    'Solo el bodeguero o el residente registran devoluciones', '42501');
  return interno.registrar_movimiento('devolucion', p_proyecto, p_lineas, p_persona_usuario, p_persona_nombre,
                                      p_destino, null, null, p_notas);
end;
$$;

create or replace function public.registrar_traslado(
  p_proyecto uuid,
  p_lineas jsonb,
  p_destino text,  -- a dónde va el sobrante
  p_motivo text,
  p_notas text default null)
returns uuid
language plpgsql security definer set search_path = ''
as $$
begin
  perform interno.exigir_proyecto_activo(p_proyecto);
  perform interno.exigir(
    interno.es_admin() or interno.tiene_rol(p_proyecto, array['bodeguero', 'residente']::public.rol_proyecto[]),
    'Solo el bodeguero o el residente registran traslados', '42501');
  return interno.registrar_movimiento('traslado', p_proyecto, p_lineas, null, null,
                                      p_destino, null, p_motivo, p_notas);
end;
$$;

-- En los ajustes la cantidad lleva signo: positiva suma, negativa resta.
create or replace function public.registrar_ajuste(
  p_proyecto uuid, p_lineas jsonb, p_motivo text, p_notas text default null)
returns uuid
language plpgsql security definer set search_path = ''
as $$
begin
  perform interno.exigir_proyecto_activo(p_proyecto);
  perform interno.exigir(interno.es_admin() or interno.tiene_permiso(p_proyecto, 'ajustes'),
    'No tienes el permiso de hacer ajustes en este proyecto', '42501');
  return interno.registrar_movimiento('ajuste', p_proyecto, p_lineas, null, null,
                                      null, null, p_motivo, p_notas);
end;
$$;

-- Anula un movimiento registrando el movimiento inverso, con el mismo costo.
create or replace function public.revertir_movimiento(p_movimiento uuid, p_motivo text)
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
  perform interno.exigir_proyecto_activo(v_orig.proyecto_id);
  perform interno.exigir(interno.es_admin() or interno.tiene_permiso(v_orig.proyecto_id, 'ajustes'),
    'No tienes el permiso de hacer ajustes en este proyecto', '42501');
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

-- El gerente revisa una entrada que no coincidía con la orden de compra.
create or replace function public.revisar_entrada(p_movimiento uuid, p_comentario text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_mov public.movimientos;
begin
  select * into v_mov from public.movimientos where id = p_movimiento;
  perform interno.exigir(v_mov.id is not null and v_mov.requiere_revision, 'Esta entrada no está marcada para revisión');
  perform interno.exigir(interno.usuario_activo(), 'Tu usuario está desactivado', '42501');
  perform interno.exigir(
    interno.es_admin() or interno.tiene_rol(v_mov.proyecto_id, array['gerente']::public.rol_proyecto[]),
    'Solo el gerente del proyecto revisa entradas', '42501');
  insert into public.revisiones_entrada (movimiento_id, proyecto_id, revisado_por, comentario)
  values (p_movimiento, v_mov.proyecto_id, auth.uid(), nullif(trim(p_comentario), ''));
end;
$$;

-- Compras registra el costo real de una línea que entró con costo estimado.
create or replace function public.valorizar_linea(
  p_linea uuid, p_costo_unitario numeric, p_nota text default null)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_l public.movimiento_lineas;
  v_c public.movimiento_lineas_costo;
  v_tipo public.tipo_movimiento;
  v_nuevo numeric;
  v_delta numeric;
  v_cant numeric;
  v_valor numeric;
  v_aplicado text;
begin
  select * into v_l from public.movimiento_lineas where id = p_linea;
  perform interno.exigir(v_l.id is not null, 'La línea no existe');
  perform interno.exigir_proyecto_activo(v_l.proyecto_id);
  perform interno.exigir(
    (interno.es_admin() or interno.tiene_rol(v_l.proyecto_id, array['compras']::public.rol_proyecto[]))
      and interno.puede_ver_costos(v_l.proyecto_id),
    'Solo Compras (con permiso de ver costos) registra costos reales', '42501');
  select * into v_c from public.movimiento_lineas_costo where linea_id = p_linea;
  select tipo into v_tipo from public.movimientos where id = v_l.movimiento_id;
  perform interno.exigir(v_c.costo_estimado, 'Esta línea ya tiene su costo real');
  perform interno.exigir(v_tipo in ('entrada', 'carga_inicial'), 'Solo se valorizan entradas');
  perform interno.exigir(
    not exists (select 1 from public.movimientos where movimiento_revertido_id = v_l.movimiento_id),
    'El movimiento fue revertido');
  perform interno.exigir(p_costo_unitario >= 0, 'El costo no puede ser negativo');

  v_nuevo := round(p_costo_unitario / v_l.factor, 6);
  v_delta := round(v_l.delta_base * (v_nuevo - v_c.costo_unitario_base), 4);

  select s.cantidad, sc.valor into v_cant, v_valor
  from public.saldos s
  join public.saldos_costo sc using (proyecto_id, material_id)
  where s.proyecto_id = v_l.proyecto_id and s.material_id = v_l.material_id
  for update;

  -- Si aún hay existencia, la diferencia ajusta su valor; si ya se consumió, se suma al consumo.
  if v_cant > 0 and v_valor + v_delta >= 0 then
    v_aplicado := 'existencia';
    update public.saldos_costo
    set valor = v_valor + v_delta, costo_promedio = round((v_valor + v_delta) / v_cant, 6)
    where proyecto_id = v_l.proyecto_id and material_id = v_l.material_id;
  else
    v_aplicado := 'consumo';
  end if;

  insert into public.valorizaciones
    (linea_id, proyecto_id, costo_anterior, costo_nuevo, delta_valor, aplicado_a, registrado_por, nota)
  values
    (p_linea, v_l.proyecto_id, v_c.costo_unitario_base, v_nuevo, v_delta, v_aplicado, auth.uid(), p_nota);
end;
$$;

-- -----------------------------------------------------------------------------
-- Compras urgentes
-- -----------------------------------------------------------------------------
create or replace function public.registrar_compra_urgente(
  p_proyecto uuid,
  p_motivo text,
  p_total_usd numeric,
  p_comprobante_ruta text,
  p_lineas jsonb,  -- [{"material_id","cantidad","unidad","costo_unitario"}]
  p_proveedor uuid default null,
  p_proveedor_texto text default null,
  p_documento_tipo public.tipo_documento default 'ticket',
  p_documento_numero text default null,
  p_fecha_compra date default current_date)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_compra uuid;
  v_l jsonb;
  v_material uuid;
  v_cant numeric;
  v_costo numeric;
begin
  perform interno.exigir_proyecto_activo(p_proyecto);
  perform interno.exigir(interno.es_admin() or interno.tiene_permiso(p_proyecto, 'compras_urgentes'),
    'No tienes el permiso de registrar compras urgentes en este proyecto', '42501');
  perform interno.validar_lineas(p_lineas);
  perform interno.exigir(p_comprobante_ruta like p_proyecto::text || '/%',
    'Falta la foto del recibo (o no corresponde a este proyecto)');
  perform interno.exigir(p_fecha_compra <= current_date + 1, 'La fecha de compra no puede ser futura');

  insert into public.compras_urgentes
    (proyecto_id, comprado_por, fecha_compra, proveedor_id, proveedor_texto,
     documento_tipo, documento_numero, motivo, total_usd, comprobante_ruta)
  values
    (p_proyecto, auth.uid(), p_fecha_compra, p_proveedor, nullif(trim(p_proveedor_texto), ''),
     p_documento_tipo, nullif(trim(p_documento_numero), ''), nullif(trim(p_motivo), ''), p_total_usd, p_comprobante_ruta)
  returning id into v_compra;

  for v_l in select value from jsonb_array_elements(p_lineas)
  loop
    v_material := (v_l ->> 'material_id')::uuid;
    v_cant := (v_l ->> 'cantidad')::numeric;
    v_costo := (v_l ->> 'costo_unitario')::numeric;
    perform interno.exigir(v_cant > 0, 'Las cantidades deben ser mayores que cero');
    perform interno.exigir(v_costo >= 0, 'Indica el costo unitario de cada material según el recibo');
    insert into public.compra_urgente_lineas
      (compra_id, proyecto_id, material_id, cantidad, unidad, factor, costo_unitario)
    values
      (v_compra, p_proyecto, v_material, v_cant, v_l ->> 'unidad',
       interno.factor(v_material, v_l ->> 'unidad'), v_costo);
  end loop;

  return v_compra;
end;
$$;

-- El bodeguero confirma o el gerente aprueba. Solo entonces suma al inventario.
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
  v_es_gerente := interno.es_admin() or interno.tiene_rol(v_c.proyecto_id, array['gerente']::public.rol_proyecto[]);
  v_es_bodega := interno.tiene_rol(v_c.proyecto_id, array['bodeguero', 'residente']::public.rol_proyecto[]);
  perform interno.exigir(v_es_gerente or v_es_bodega,
    'Solo el bodeguero confirma o el gerente aprueba compras urgentes', '42501');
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

-- -----------------------------------------------------------------------------
-- Requisiciones: borrador → enviada → aprobada/rechazada → comprada → recibida
-- -----------------------------------------------------------------------------
create or replace function public.enviar_requisicion(p_requisicion uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_r public.requisiciones;
begin
  select * into v_r from public.requisiciones where id = p_requisicion for update;
  perform interno.exigir(v_r.id is not null, 'La requisición no existe');
  perform interno.exigir_proyecto_activo(v_r.proyecto_id);
  perform interno.exigir(v_r.creado_por = auth.uid(), 'Solo quien creó la requisición la envía', '42501');
  perform interno.exigir(v_r.estado = 'borrador', 'La requisición ya fue enviada');
  perform interno.exigir(exists (select 1 from public.requisicion_lineas where requisicion_id = p_requisicion),
    'Agrega al menos un material');
  update public.requisiciones set estado = 'enviada', enviada_en = now() where id = p_requisicion;
end;
$$;

-- Solo el área de compras (permiso aprobar_requisiciones) aprueba o rechaza.
create or replace function public.decidir_requisicion(
  p_requisicion uuid, p_aprobar boolean, p_motivo text default null)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_r public.requisiciones;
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
  update public.requisiciones
  set estado = case when p_aprobar then 'aprobada'::public.estado_requisicion
                    else 'rechazada'::public.estado_requisicion end,
      decidido_por = auth.uid(), decidido_en = now(),
      motivo_rechazo = case when p_aprobar then null else p_motivo end
  where id = p_requisicion;
end;
$$;

-- Compras registra la orden de compra: proveedor, número, cantidades y precios.
-- p_lineas: [{"linea_id": "...", "cantidad_comprada": 3, "precio_unitario": 55.00}]
-- Ambos datos van en la unidad de la línea; si no se indica cantidad, se compra lo pedido.
create or replace function public.marcar_requisicion_comprada(
  p_requisicion uuid, p_numero_oc text, p_proveedor uuid, p_lineas jsonb default '[]'::jsonb)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_r public.requisiciones;
  v_l jsonb;
  v_linea public.requisicion_lineas;
begin
  select * into v_r from public.requisiciones where id = p_requisicion for update;
  perform interno.exigir(v_r.id is not null, 'La requisición no existe');
  perform interno.exigir_proyecto_activo(v_r.proyecto_id);
  perform interno.exigir(interno.tiene_rol(v_r.proyecto_id, array['compras']::public.rol_proyecto[]),
    'Solo el área de compras registra la compra', '42501');
  perform interno.exigir(v_r.estado = 'aprobada', 'Solo se compra una requisición aprobada');
  perform interno.exigir(length(trim(coalesce(p_numero_oc, ''))) > 0, 'Indica el número de orden de compra');
  perform interno.exigir(p_proveedor is not null, 'Indica el proveedor');

  for v_l in select value from jsonb_array_elements(coalesce(p_lineas, '[]'::jsonb))
  loop
    select * into v_linea from public.requisicion_lineas
    where id = (v_l ->> 'linea_id')::uuid and requisicion_id = p_requisicion;
    perform interno.exigir(v_linea.id is not null, 'Una línea no pertenece a esta requisición');
    if nullif(v_l ->> 'cantidad_comprada', '') is not null then
      perform interno.exigir((v_l ->> 'cantidad_comprada')::numeric >= 0, 'Cantidad comprada inválida');
      update public.requisicion_lineas
      set cantidad_comprada_base = round((v_l ->> 'cantidad_comprada')::numeric * v_linea.factor, 4)
      where id = v_linea.id;
    end if;
    if nullif(v_l ->> 'precio_unitario', '') is not null then
      perform interno.exigir((v_l ->> 'precio_unitario')::numeric >= 0, 'Precio inválido');
      insert into public.requisicion_precios (linea_id, proyecto_id, precio_unitario_base)
      values (v_linea.id, v_r.proyecto_id, round((v_l ->> 'precio_unitario')::numeric / v_linea.factor, 6));
    end if;
  end loop;

  update public.requisiciones
  set estado = 'comprada', numero_oc = trim(p_numero_oc), proveedor_id = p_proveedor,
      comprada_por = auth.uid(), comprada_en = now()
  where id = p_requisicion;
end;
$$;

-- -----------------------------------------------------------------------------
-- Herramientas
-- -----------------------------------------------------------------------------
create or replace function public.prestar_herramienta(
  p_herramienta uuid,
  p_responsable_usuario uuid default null,
  p_responsable_nombre text default null,
  p_devolver_antes_de date default null,
  p_notas text default null)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_h public.herramientas;
  v_prestamo uuid;
begin
  select * into v_h from public.herramientas where id = p_herramienta for update;
  perform interno.exigir(v_h.id is not null, 'La herramienta no existe');
  perform interno.exigir(v_h.proyecto_id is not null, 'Asigna la herramienta a un proyecto antes de prestarla');
  perform interno.exigir_proyecto_activo(v_h.proyecto_id);
  perform interno.exigir(
    interno.es_admin() or interno.tiene_rol(v_h.proyecto_id, array['bodeguero', 'residente']::public.rol_proyecto[]),
    'Solo el bodeguero o el residente prestan herramientas', '42501');
  perform interno.exigir(v_h.estado = 'disponible', format('La herramienta no está disponible (estado: %s)', v_h.estado));

  insert into public.prestamos
    (herramienta_id, proyecto_id, responsable_usuario_id, responsable_nombre, entregado_por, devolver_antes_de, notas)
  values
    (p_herramienta, v_h.proyecto_id, p_responsable_usuario, nullif(trim(p_responsable_nombre), ''),
     auth.uid(), p_devolver_antes_de, p_notas)
  returning id into v_prestamo;

  update public.herramientas set estado = 'prestada' where id = p_herramienta;
  return v_prestamo;
end;
$$;

create or replace function public.devolver_herramienta(
  p_herramienta uuid, p_condicion public.condicion_herramienta, p_notas text default null)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_h public.herramientas;
  v_p public.prestamos;
  v_dev uuid;
begin
  select * into v_h from public.herramientas where id = p_herramienta for update;
  perform interno.exigir(v_h.id is not null, 'La herramienta no existe');
  perform interno.exigir(v_h.estado = 'prestada', 'La herramienta no está prestada');
  select p.* into v_p from public.prestamos p
  where p.herramienta_id = p_herramienta
    and not exists (select 1 from public.devoluciones d where d.prestamo_id = p.id)
  order by p.entregado_en desc
  limit 1;
  perform interno.exigir(v_p.id is not null, 'No se encontró el préstamo abierto');
  perform interno.exigir_proyecto_activo(v_p.proyecto_id);
  perform interno.exigir(
    interno.es_admin() or interno.tiene_rol(v_p.proyecto_id, array['bodeguero', 'residente']::public.rol_proyecto[]),
    'Solo el bodeguero o el residente reciben herramientas', '42501');
  perform interno.exigir(p_condicion = 'buena' or length(trim(coalesce(p_notas, ''))) > 0,
    'Describe el daño o la pérdida');

  insert into public.devoluciones (prestamo_id, proyecto_id, recibido_por, condicion, notas)
  values (v_p.id, v_p.proyecto_id, auth.uid(), p_condicion, p_notas)
  returning id into v_dev;

  update public.herramientas
  set estado = case p_condicion
                 when 'buena' then 'disponible'::public.estado_herramienta
                 when 'danada' then 'danada'::public.estado_herramienta
                 else 'extraviada'::public.estado_herramienta
               end
  where id = p_herramienta;
  return v_dev;
end;
$$;

-- Cambia el estado (mantenimiento, baja, reparada...) o la ubicación de una herramienta.
-- p_proyecto null = bodega de la empresa.
create or replace function public.cambiar_herramienta(
  p_herramienta uuid, p_estado public.estado_herramienta, p_proyecto uuid, p_motivo text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_h public.herramientas;
  v_bodega public.rol_proyecto[] := array['gerente', 'bodeguero', 'residente']::public.rol_proyecto[];
  v_permitido boolean;
begin
  select * into v_h from public.herramientas where id = p_herramienta for update;
  perform interno.exigir(v_h.id is not null, 'La herramienta no existe');
  perform interno.exigir(interno.usuario_activo(), 'Tu usuario está desactivado', '42501');
  perform interno.exigir(v_h.estado <> 'prestada', 'Primero registra la devolución');
  perform interno.exigir(p_estado <> 'prestada', 'Para prestar usa la opción Prestar');
  perform interno.exigir(length(trim(coalesce(p_motivo, ''))) > 0, 'Escribe el motivo del cambio');
  if p_proyecto is not null then
    perform interno.exigir(
      exists (select 1 from public.proyectos where id = p_proyecto and estado = 'activo'),
      'El proyecto de destino no está activo');
  end if;

  v_permitido := interno.es_admin()
    or (
      (v_h.proyecto_id is null or interno.tiene_rol(v_h.proyecto_id, v_bodega))
      and (p_proyecto is null or p_proyecto is not distinct from v_h.proyecto_id or interno.tiene_rol(p_proyecto, v_bodega))
      and (v_h.proyecto_id is not null or p_proyecto is not null));
  perform interno.exigir(v_permitido, 'No tienes permiso para mover o cambiar esta herramienta', '42501');

  insert into public.herramienta_cambios
    (herramienta_id, de_proyecto_id, a_proyecto_id, de_estado, a_estado, motivo, registrado_por)
  values
    (p_herramienta, v_h.proyecto_id, p_proyecto, v_h.estado, p_estado, trim(p_motivo), auth.uid());

  update public.herramientas set estado = p_estado, proyecto_id = p_proyecto where id = p_herramienta;
end;
$$;

-- -----------------------------------------------------------------------------
-- Proyectos: archivar y reabrir
-- -----------------------------------------------------------------------------
create or replace function public.archivar_proyecto(p_proyecto uuid, p_nota text default null)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_estado public.estado_proyecto;
  v_con_stock integer;
begin
  perform interno.exigir(interno.usuario_activo(), 'Tu usuario está desactivado', '42501');
  select estado into v_estado from public.proyectos where id = p_proyecto for update;
  perform interno.exigir(v_estado is not null, 'El proyecto no existe');
  perform interno.exigir(
    interno.es_admin() or interno.tiene_rol(p_proyecto, array['gerente']::public.rol_proyecto[]),
    'Solo el gerente del proyecto o el administrador archivan', '42501');
  perform interno.exigir(v_estado = 'activo', 'El proyecto ya está archivado');

  select count(*) into v_con_stock from public.saldos where proyecto_id = p_proyecto and cantidad > 0;
  perform interno.exigir(v_con_stock = 0, format(
    'Quedan %s materiales con existencia. Regístralos como traslado (sobrante) o ajuste antes de archivar.', v_con_stock));
  perform interno.exigir(
    not exists (select 1 from public.herramientas where proyecto_id = p_proyecto),
    'Hay herramientas asignadas al proyecto: devuélvelas a la bodega de la empresa o trasládalas');
  perform interno.exigir(
    not exists (select 1 from public.compras_urgentes where proyecto_id = p_proyecto and estado = 'pendiente'),
    'Hay compras urgentes pendientes de confirmar');

  update public.proyectos
  set estado = 'archivado', archivado_en = now(), archivado_por = auth.uid()
  where id = p_proyecto;

  insert into public.bitacora (usuario_id, accion, tabla, registro_id, proyecto_id, motivo, dispositivo)
  values (auth.uid(), 'ARCHIVAR', 'proyectos', p_proyecto::text, p_proyecto, p_nota, interno.dispositivo());
end;
$$;

create or replace function public.reabrir_proyecto(p_proyecto uuid, p_motivo text)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform interno.exigir(interno.es_admin(), 'Solo el administrador reabre proyectos', '42501');
  perform interno.exigir(length(trim(coalesce(p_motivo, ''))) > 0, 'Escribe el motivo para reabrir');
  update public.proyectos
  set estado = 'activo', archivado_en = null, archivado_por = null
  where id = p_proyecto and estado = 'archivado';
  perform interno.exigir(found, 'El proyecto no existe o no está archivado');
  insert into public.bitacora (usuario_id, accion, tabla, registro_id, proyecto_id, motivo, dispositivo)
  values (auth.uid(), 'REABRIR', 'proyectos', p_proyecto::text, p_proyecto, trim(p_motivo), interno.dispositivo());
end;
$$;

-- -----------------------------------------------------------------------------
-- Administración de usuarios (la invitación y el bloqueo en Auth los hace la
-- Edge Function admin-usuarios; aquí se cambia el perfil).
-- -----------------------------------------------------------------------------
create or replace function public.admin_actualizar_usuario(
  p_usuario uuid,
  p_nombre text default null,
  p_telefono text default null,
  p_es_admin boolean default null,
  p_activo boolean default null)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform interno.exigir(interno.es_admin(), 'Solo el administrador administra usuarios', '42501');
  perform interno.exigir(
    p_usuario <> auth.uid() or (coalesce(p_activo, true) and coalesce(p_es_admin, true)),
    'No puedes desactivarte ni quitarte el rol de administrador a ti mismo');
  update public.perfiles
  set nombre = coalesce(nullif(trim(p_nombre), ''), nombre),
      telefono = coalesce(p_telefono, telefono),
      es_admin = coalesce(p_es_admin, es_admin),
      activo = coalesce(p_activo, activo)
  where id = p_usuario;
  perform interno.exigir(found, 'El usuario no existe');
end;
$$;

-- -----------------------------------------------------------------------------
-- Privilegios de ejecución
-- -----------------------------------------------------------------------------
-- Las piezas que escriben stock solo se usan dentro de otras funciones.
revoke all on function interno.aplicar_linea(uuid, uuid, numeric, numeric) from public, authenticated;
revoke all on function interno.insertar_linea(uuid, uuid, uuid, numeric, text, numeric, numeric, numeric, boolean, uuid)
  from public, authenticated;
revoke all on function interno.registrar_movimiento(public.tipo_movimiento, uuid, jsonb, uuid, text, text, text, text, text)
  from public, authenticated;

revoke all on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated;
