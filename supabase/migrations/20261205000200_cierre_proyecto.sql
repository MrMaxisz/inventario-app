-- =============================================================================
-- Migración 14 · Cerrar proyecto (Fase 2).
--
-- La base ya tenía archivar_proyecto (bloquea con existencia, herramientas
-- asignadas o compras urgentes pendientes) y reabrir_proyecto (solo el admin,
-- con motivo). Esto agrega resumen_cierre(): los números de la lista de
-- verificación, contados con las mismas reglas que usa archivar_proyecto, para
-- que la pantalla diga exactamente lo que la base va a exigir.
--
-- Solo da cantidades (nunca montos), así que la puede pedir cualquier miembro
-- del proyecto o el admin.
-- =============================================================================

create or replace function public.resumen_cierre(p_proyecto uuid)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform interno.exigir(
    interno.es_admin() or p_proyecto in (select interno.mis_proyectos()),
    'No tienes acceso a este proyecto', '42501');

  return jsonb_build_object(
    -- Bloquean el archivado:
    'materiales_con_existencia',
      (select count(*) from public.saldos where proyecto_id = p_proyecto and cantidad > 0),
    'herramientas_asignadas',
      (select count(*) from public.herramientas where proyecto_id = p_proyecto),
    'herramientas_prestadas',
      (select count(*) from public.herramientas where proyecto_id = p_proyecto and estado = 'prestada'),
    'compras_pendientes',
      (select count(*) from public.compras_urgentes where proyecto_id = p_proyecto and estado = 'pendiente'),
    -- Solo avisan:
    'entradas_sin_revisar',
      (select count(*) from public.movimientos m
       where m.proyecto_id = p_proyecto and m.requiere_revision
         and not exists (select 1 from public.revisiones_entrada r where r.movimiento_id = m.id)
         and not exists (select 1 from public.movimientos x where x.movimiento_revertido_id = m.id)),
    'requisiciones_abiertas',
      (select count(*) from public.requisiciones
       where proyecto_id = p_proyecto and estado in ('borrador', 'enviada', 'aprobada', 'comprada')),
    'lineas_costo_estimado',
      (select count(*) from public.movimiento_lineas_costo c
       join public.movimiento_lineas l on l.id = c.linea_id
       join public.movimientos m on m.id = l.movimiento_id
       where c.proyecto_id = p_proyecto and c.costo_estimado
         and m.tipo in ('entrada', 'carga_inicial')
         and not exists (select 1 from public.valorizaciones v where v.linea_id = c.linea_id)
         and not exists (select 1 from public.movimientos x where x.movimiento_revertido_id = m.id))
  );
end;
$$;

revoke all on function public.resumen_cierre(uuid) from public, anon;
grant execute on function public.resumen_cierre(uuid) to authenticated;
