-- =============================================================================
-- COMPLEMENTO DE LA DEMO · TODO ES FICTICIO
-- Niveles con monto asignado, herramientas (una prestada, una en mantenimiento),
-- expediente e imprevistos para el Proyecto Demo A.
--
-- Se puede correr varias veces: cada bloque solo agrega lo que falta. Sirve para
-- completar una demo cargada antes de que existieran estas pantallas:
--   npx supabase db query --linked -f supabase/seed/03_demo_complemento.sql
-- y luego `node scripts/subir-fotos-demo.mjs` para los PDF del expediente.
-- En local corre solo, después de 02_datos_demo.sql, con `npm run db:reset`.
-- =============================================================================

create or replace function pg_temp.como(p_correo text) returns uuid language plpgsql as $$
declare v uuid;
begin
  select id into v from auth.users where email = p_correo;
  if v is null then
    raise exception 'Falta el usuario de demostración %. Créalo antes de cargar los datos.', p_correo;
  end if;
  perform set_config('request.jwt.claims', json_build_object('sub', v, 'role', 'authenticated', 'aal', 'aal2')::text, false);
  perform set_config('request.jwt.claim.sub', v::text, false);
  return v;
end $$;

do $$
declare
  v_proyecto uuid := (select id from public.proyectos where codigo = 'DEMO-A');
  v_nivel3 uuid;
  v_nivel4 uuid;
  v_cuarto uuid;
  v_taladro uuid;
  v_resuelto uuid;
  v_descartado uuid;
begin
  if v_proyecto is null then
    raise notice 'No existe DEMO-A: no se agrega el complemento.';
    return;
  end if;

  -- Niveles y frentes, con monto de materiales asignado.
  perform pg_temp.como('residente@demo.test');
  insert into public.frentes (proyecto_id, nombre, tipo, orden)
  select v_proyecto, f.nombre, f.tipo, f.orden
  from (values ('Nivel 3 (ficticio)', 'nivel', 3), ('Nivel 4 (ficticio)', 'nivel', 4), ('Cuarto eléctrico (ficticio)', 'area', 10))
    as f(nombre, tipo, orden)
  where not exists (select 1 from public.frentes x where x.proyecto_id = v_proyecto and lower(x.nombre) = lower(f.nombre));

  select id into v_nivel3 from public.frentes where proyecto_id = v_proyecto and nombre = 'Nivel 3 (ficticio)';
  select id into v_nivel4 from public.frentes where proyecto_id = v_proyecto and nombre = 'Nivel 4 (ficticio)';
  select id into v_cuarto from public.frentes where proyecto_id = v_proyecto and nombre = 'Cuarto eléctrico (ficticio)';

  insert into public.frente_montos (frente_id, proyecto_id, materiales_usd, actualizado_por)
  select m.frente, v_proyecto, m.monto, (select id from auth.users where email = 'gerente@demo.test')
  from (values (v_nivel3, 3000.00), (v_nivel4, 2500.00), (v_cuarto, 4000.00)) as m(frente, monto)
  where not exists (select 1 from public.frente_montos x where x.frente_id = m.frente);

  -- Herramientas del proyecto: disponibles, una prestada y una en mantenimiento.
  if not exists (select 1 from public.herramientas where proyecto_id = v_proyecto) then
    perform pg_temp.como('bodega@demo.test');
    insert into public.herramientas (codigo, nombre, marca, modelo, serie, valor_referencia, proyecto_id, estado, notas)
    values
      ('DEMO-H-001', 'Taladro percutor (ficticio)', 'Marca ficticia', 'TP-500', 'SF-0001', 120.00, v_proyecto, 'disponible', null),
      ('DEMO-H-002', 'Multímetro digital (ficticio)', 'Marca ficticia', 'MD-20', 'SF-0002', 85.00, v_proyecto, 'disponible', null),
      ('DEMO-H-003', 'Escalera de tijera 8 pies (ficticio)', 'Marca ficticia', 'ET-8', null, 140.00, v_proyecto, 'disponible', null),
      ('DEMO-H-004', 'Ponchadora hidráulica (ficticio)', 'Marca ficticia', 'PH-12', 'SF-0004', 310.00, v_proyecto, 'mantenimiento', 'En revisión por fuga de aceite (ficticio)'),
      ('DEMO-H-005', 'Guía pasacables 30 m (ficticio)', 'Marca ficticia', 'GP-30', null, 45.00, v_proyecto, 'disponible', null);
    select id into v_taladro from public.herramientas where codigo = 'DEMO-H-001';
    perform public.prestar_herramienta(v_taladro, (select id from auth.users where email = 'tecnico@demo.test'), null, current_date + 3, 'Para anclajes del nivel 4 (ficticio)');
  end if;

  -- Expediente: las fichas; los PDF de relleno los sube scripts/subir-fotos-demo.mjs.
  perform pg_temp.como('residente@demo.test');
    insert into public.documentos_proyecto
      (proyecto_id, tipo, nombre, archivo_nombre, ruta, mime, tamano_bytes, periodo, frente_id)
    select v_proyecto, d.tipo, d.nombre, d.archivo,
      v_proyecto::text || '/demo/' || d.archivo, 'application/pdf', 670, d.periodo, d.frente
    from (values
      ('planilla', 'Planilla semanal (ficticio)', 'planilla-ficticia.pdf', 'Semana 49', v_nivel3),
      ('plano', 'Plano de canalización (ficticio)', 'plano-ficticio.pdf', null, v_nivel3),
      ('plano', 'Diagrama unifilar (ficticio)', 'unifilar-ficticio.pdf', null, v_cuarto)
    ) d(tipo, nombre, archivo, periodo, frente)
  where not exists (select 1 from public.documentos_proyecto x where x.ruta = v_proyecto::text || '/demo/' || d.archivo);

  -- Imprevistos: uno abierto, uno resuelto y uno descartado.
  if not exists (select 1 from public.imprevistos where proyecto_id = v_proyecto) then
    perform pg_temp.como('gerente@demo.test');
    perform public.guardar_imprevisto(p_proyecto => v_proyecto, p_descripcion => 'Ruta adicional de canalización (ficticio)',
      p_monto => 185, p_frente => v_nivel3);
    v_resuelto := public.guardar_imprevisto(p_proyecto => v_proyecto, p_descripcion => 'Reposición de lámparas (ficticio)', p_monto => 60);
    v_descartado := public.guardar_imprevisto(p_proyecto => v_proyecto, p_descripcion => 'Conectores adicionales (ficticio)', p_monto => 35);
    perform public.cerrar_imprevisto(v_resuelto, 'resuelto', 'Reposición registrada en las compras (ficticio)');
    perform public.cerrar_imprevisto(v_descartado, 'descartado', 'Se usaron conectores disponibles (ficticio)');
  end if;
end;
$$;

-- Limpia la identidad simulada de esta sesión.
select set_config('request.jwt.claims', '', false), set_config('request.jwt.claim.sub', '', false);
