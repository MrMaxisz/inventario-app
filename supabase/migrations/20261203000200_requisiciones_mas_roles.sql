-- Requisiciones: además del residente (o supervisor), ahora también las crean
-- el gerente, el bodeguero y el administrador. Compras las aprueba y compra;
-- técnico y lectura no las crean. Editar, agregar materiales, enviar y borrar
-- el borrador siguen siendo solo de quien la creó.
drop policy requisiciones_crear on public.requisiciones;
create policy requisiciones_crear on public.requisiciones for insert to authenticated
  with check (
    (interno.es_admin()
      or interno.tiene_rol(proyecto_id, array['residente', 'gerente', 'bodeguero']::public.rol_proyecto[]))
    and exists (select 1 from public.proyectos p where p.id = proyecto_id and p.estado = 'activo'));
