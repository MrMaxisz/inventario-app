-- =============================================================================
-- VACÍA LOS DATOS DE DEMOSTRACIÓN · SOLO PARA LA DEMO
-- Borra proyectos, catálogo, movimientos, requisiciones, compras, saldos y la
-- bitácora, y reinicia los números (REQ-0001, compra #1…), para volver a cargar
-- supabase/seed/02_datos_demo.sql después de un ensayo.
--
-- Conserva los usuarios (auth.users y perfiles), las fotos ya subidas a Storage y
-- las preguntas y sugerencias del personal (tabla sugerencias).
-- Se niega a correr si existe algún proyecto que no sea de demo (código DEMO-…),
-- para que nunca borre datos reales.
--
-- No se usa en local: allí `npm run db:reset` hace lo mismo y más.
-- =============================================================================

do $$
declare
  t text;
  -- Todas las tablas de la app menos perfiles (los usuarios se conservan).
  tablas text[] := array[
    'proyectos', 'presupuestos', 'proyecto_miembros', 'unidades', 'materiales',
    'material_unidades', 'proveedores', 'material_proveedores', 'requisiciones',
    'requisicion_lineas', 'requisicion_precios', 'compras_urgentes',
    'compra_urgente_lineas', 'movimientos', 'movimiento_lineas',
    'movimiento_lineas_costo', 'saldos', 'saldos_costo', 'valorizaciones',
    'revisiones_entrada', 'herramientas', 'prestamos', 'devoluciones',
    'herramienta_cambios', 'solicitudes_herramienta', 'bitacora'];
  -- Tablas que en uso normal no se pueden vaciar (migración de seguridad).
  inmutables text[] := array[
    'movimientos', 'movimiento_lineas', 'movimiento_lineas_costo', 'valorizaciones',
    'revisiones_entrada', 'compra_urgente_lineas', 'requisicion_precios',
    'prestamos', 'devoluciones', 'herramienta_cambios', 'bitacora'];
begin
  if exists (select 1 from public.proyectos where codigo not like 'DEMO-%') then
    raise exception 'Hay proyectos que no son de demostración: no se borró nada.';
  end if;

  foreach t in array inmutables loop
    execute format('alter table public.%I disable trigger inmutable_truncate', t);
  end loop;

  execute 'truncate ' || (select string_agg(format('public.%I', x), ', ') from unnest(tablas) x)
       || ' restart identity cascade';

  foreach t in array inmutables loop
    execute format('alter table public.%I enable trigger inmutable_truncate', t);
  end loop;
end
$$;
