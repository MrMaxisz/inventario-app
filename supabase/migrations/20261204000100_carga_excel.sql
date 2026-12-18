-- =============================================================================
-- Migración 12 · Carga inicial desde Excel (Fase 2).
--
-- La app lee la plantilla en el navegador, muestra la vista previa con los
-- errores por fila y, al confirmar, llama a cargar_inventario_inicial. Esa
-- función, en una sola transacción:
--   1. crea los materiales que no están en el catálogo (código, descripción,
--      categoría y unidad base de la plantilla);
--   2. busca cada código (sin distinguir mayúsculas) y registra un solo
--      movimiento de tipo carga_inicial con todas las líneas.
-- Si una fila falla, no queda nada: ni materiales nuevos ni existencias.
--
-- Quién: el administrador o el gerente, bodeguero o residente del proyecto
-- activo (los mismos que ya podían cargar; todos ellos pueden crear materiales).
-- El costo solo se toma si quien carga puede ver costos del proyecto.
-- =============================================================================

-- Una carga inicial trae todo el inventario de una vez: hasta 1000 líneas
-- (los demás registros siguen con el máximo de 200).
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
  perform interno.exigir(
    p_lineas is not null and jsonb_typeof(p_lineas) = 'array' and jsonb_array_length(p_lineas) > 0,
    'Agrega al menos un material');
  perform interno.exigir(jsonb_array_length(p_lineas) <= 1000, 'Máximo 1000 materiales por carga inicial');
  v_ver_costos := interno.puede_ver_costos(p_proyecto);

  insert into public.movimientos (proyecto_id, tipo, registrado_por, motivo, notas)
  values (p_proyecto, 'carga_inicial', auth.uid(), 'Carga inicial desde plantilla', nullif(trim(p_notas), ''))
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

-- Formato:
--   p_nuevos: [{"fila": 5, "codigo": "TUB-PVC-34", "descripcion": "...", "categoria": "Tubería", "unidad_base": "u"}]
--   p_lineas: [{"fila": 5, "codigo": "TUB-PVC-34", "cantidad": 40, "unidad": "u", "costo_unitario": 1.25}]
-- "fila" es la fila del Excel y solo se usa en los mensajes de error.
-- "unidad" vacía = la unidad base del material.
create or replace function public.cargar_inventario_inicial(
  p_proyecto uuid, p_nuevos jsonb, p_lineas jsonb, p_notas text default null)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_n jsonb;
  v_l jsonb;
  v_fila text;
  v_codigo text;
  v_unidad text;
  v_base text;
  v_material uuid;
  v_vistos uuid[] := '{}';
  v_lineas jsonb := '[]'::jsonb;
begin
  perform interno.exigir_proyecto_activo(p_proyecto);
  perform interno.exigir(
    interno.es_admin()
      or interno.tiene_rol(p_proyecto, array['gerente', 'bodeguero', 'residente']::public.rol_proyecto[]),
    'No tienes permiso para cargar el inventario inicial', '42501');
  perform interno.exigir(p_nuevos is null or jsonb_typeof(p_nuevos) = 'array', 'La lista de materiales nuevos no es válida');
  perform interno.exigir(coalesce(jsonb_array_length(p_nuevos), 0) <= 1000, 'Máximo 1000 materiales nuevos por carga inicial');
  perform interno.exigir(
    p_lineas is not null and jsonb_typeof(p_lineas) = 'array' and jsonb_array_length(p_lineas) > 0,
    'El archivo no trae ninguna cantidad para cargar');

  -- 1. Materiales nuevos.
  for v_n in select value from jsonb_array_elements(coalesce(p_nuevos, '[]'::jsonb))
  loop
    v_fila := coalesce('Fila ' || (v_n ->> 'fila') || ': ', '');
    v_codigo := trim(coalesce(v_n ->> 'codigo', ''));
    perform interno.exigir(length(v_codigo) > 0, v_fila || 'falta el código del material');
    perform interno.exigir(
      not exists (select 1 from public.materiales where lower(codigo) = lower(v_codigo)),
      format('%sel código %s ya existe en el catálogo', v_fila, v_codigo));
    perform interno.exigir(length(trim(coalesce(v_n ->> 'descripcion', ''))) > 0,
      format('%sfalta la descripción del material nuevo %s', v_fila, v_codigo));
    perform interno.exigir(exists (select 1 from public.unidades where codigo = v_n ->> 'unidad_base'),
      format('%sla unidad base «%s» no existe en el catálogo', v_fila, coalesce(v_n ->> 'unidad_base', '')));
    insert into public.materiales (codigo, descripcion, categoria, unidad_base)
    values (v_codigo, v_n ->> 'descripcion', coalesce(v_n ->> 'categoria', ''), v_n ->> 'unidad_base');
  end loop;

  -- 2. Líneas: código → material, unidad válida, sin repetidos.
  for v_l in select value from jsonb_array_elements(p_lineas)
  loop
    v_fila := coalesce('Fila ' || (v_l ->> 'fila') || ': ', '');
    v_codigo := trim(coalesce(v_l ->> 'codigo', ''));
    select id, unidad_base into v_material, v_base
    from public.materiales
    where lower(codigo) = lower(v_codigo) and activo
    order by codigo = v_codigo desc
    limit 1;
    perform interno.exigir(v_material is not null,
      format('%sel código %s no está en el catálogo o está desactivado', v_fila, v_codigo));
    perform interno.exigir(not v_material = any (v_vistos),
      format('%sel código %s está repetido en el archivo', v_fila, v_codigo));
    v_vistos := v_vistos || v_material;
    v_unidad := coalesce(nullif(trim(v_l ->> 'unidad'), ''), v_base);
    perform interno.exigir(
      v_unidad = v_base or exists (select 1 from public.material_unidades where material_id = v_material and unidad = v_unidad),
      format('%sla unidad «%s» no está configurada para %s (se cuenta en %s)', v_fila, v_unidad, v_codigo, v_base));
    perform interno.exigir(jsonb_typeof(v_l -> 'cantidad') = 'number' and (v_l ->> 'cantidad')::numeric > 0,
      format('%sla cantidad de %s debe ser un número mayor que cero', v_fila, v_codigo));
    perform interno.exigir(
      v_l -> 'costo_unitario' is null or jsonb_typeof(v_l -> 'costo_unitario') = 'null'
        or (jsonb_typeof(v_l -> 'costo_unitario') = 'number' and (v_l ->> 'costo_unitario')::numeric >= 0),
      format('%sel costo de %s debe ser un número mayor o igual que cero', v_fila, v_codigo));
    v_lineas := v_lineas || jsonb_build_array(jsonb_build_object(
      'material_id', v_material,
      'cantidad', v_l -> 'cantidad',
      'unidad', v_unidad,
      'costo_unitario', case when jsonb_typeof(v_l -> 'costo_unitario') = 'number' then v_l -> 'costo_unitario' end));
  end loop;

  return public.registrar_carga_inicial(p_proyecto, v_lineas, p_notas);
end;
$$;

revoke all on function public.cargar_inventario_inicial(uuid, jsonb, jsonb, text) from public, anon;
grant execute on function public.cargar_inventario_inicial(uuid, jsonb, jsonb, text) to authenticated;
