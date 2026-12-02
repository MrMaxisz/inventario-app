-- =============================================================================
-- Migración 4 de 5 · Almacenamiento privado de comprobantes y tiempo real.
-- Ruta de cada foto: <proyecto_id>/<año>/<uuid>.jpg
-- =============================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('comprobantes', 'comprobantes', false, 1048576, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

-- Puede subir quien tiene un rol con registro en un proyecto activo.
create or replace function interno.puede_subir_comprobante(p_proyecto uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select p_proyecto is not null
     and exists (select 1 from public.proyectos where id = p_proyecto and estado = 'activo')
     and (interno.es_admin()
          or interno.tiene_rol(p_proyecto, array['compras', 'gerente', 'bodeguero', 'residente', 'tecnico']::public.rol_proyecto[]))
$$;
grant execute on function interno.puede_subir_comprobante(uuid) to authenticated;

-- Ver: solo quien tiene acceso al proyecto de la carpeta.
create policy comprobantes_leer on storage.objects for select to authenticated
  using (
    bucket_id = 'comprobantes'
    and interno.uuid_o_nulo((storage.foldername(name))[1]) in (select interno.mis_proyectos()));

-- Subir: solo a la carpeta de un proyecto propio y activo.
create policy comprobantes_subir on storage.objects for insert to authenticated
  with check (
    bucket_id = 'comprobantes'
    and interno.puede_subir_comprobante(interno.uuid_o_nulo((storage.foldername(name))[1])));

-- Sin políticas de UPDATE ni DELETE: una foto subida no se cambia ni se borra desde la app.

-- -----------------------------------------------------------------------------
-- Realtime: avisos de cambios. Respetan RLS: cada quien recibe solo lo de sus proyectos.
-- -----------------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table
      public.saldos, public.movimientos, public.requisiciones,
      public.compras_urgentes, public.herramientas;
  end if;
end;
$$;
