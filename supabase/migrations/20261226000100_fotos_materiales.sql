-- =============================================================================
-- Fotos de los materiales del catálogo.
--  · foto / foto_fuente: foto del proveedor. Enlace https a su sitio, o ruta en el
--    bucket público «materiales» (fotos sacadas de los catálogos PDF), y el nombre
--    del proveedor. Se cargan desde la consola.
--  · foto_propia: foto tomada por el equipo (ruta en el bucket). Si hay, se muestra
--    en lugar de la del proveedor; al quitarla vuelve la del proveedor.
-- =============================================================================

alter table public.materiales
  add column if not exists foto text,
  add column if not exists foto_fuente text,
  add column if not exists foto_propia text;

alter table public.materiales drop constraint if exists materiales_foto_valida;
alter table public.materiales add constraint materiales_foto_valida check (
  foto is null
  or (length(foto) <= 500 and (foto ~ '^https://[^\s"''<>]+$' or foto ~ '^[a-z0-9_-]+(/[A-Za-z0-9_.-]+)+$'))
);

alter table public.materiales drop constraint if exists materiales_foto_propia_valida;
alter table public.materiales add constraint materiales_foto_propia_valida check (
  foto_propia is null or (length(foto_propia) <= 200 and foto_propia ~ '^propias/[A-Za-z0-9_-]+/[A-Za-z0-9_.-]+$')
);

comment on column public.materiales.foto is 'Foto del proveedor: enlace https a su sitio, o ruta en el bucket público «materiales».';
comment on column public.materiales.foto_fuente is 'Proveedor del que salió la foto.';
comment on column public.materiales.foto_propia is 'Foto tomada por el equipo (ruta en el bucket «materiales»). Tiene prioridad sobre la del proveedor.';

-- Bucket público: son fotos de productos, sin datos privados. Leerlas no pide sesión.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('materiales', 'materiales', true, 1048576, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

-- Subir, cambiar o borrar fotos: los mismos que editan el catálogo (administrador y Compras),
-- y solo en la carpeta «propias». La carpeta «proveedores» se carga desde la consola.
create policy materiales_fotos_subir on storage.objects for insert to authenticated
  with check (
    bucket_id = 'materiales'
    and (storage.foldername(name))[1] = 'propias'
    and (interno.es_admin() or interno.tiene_rol_en_alguno(array['compras']::public.rol_proyecto[])));

create policy materiales_fotos_borrar on storage.objects for delete to authenticated
  using (
    bucket_id = 'materiales'
    and (storage.foldername(name))[1] = 'propias'
    and (interno.es_admin() or interno.tiene_rol_en_alguno(array['compras']::public.rol_proyecto[])));

-- Borrar desde la app pide además poder leer la lista del bucket (las fotos ya son públicas).
create policy materiales_fotos_leer on storage.objects for select to authenticated
  using (bucket_id = 'materiales');

-- La tabla solo deja cambiar columnas una por una: desde la app solo la foto propia.
-- Quién puede cambiarla lo sigue decidiendo la política materiales_editar (administrador y Compras).
grant update (foto_propia) on public.materiales to authenticated;
