-- Nombre del proveedor y su código para cada material, visibles para todos los usuarios.
-- Los precios de lista siguen protegidos: esta función no los devuelve.
create function public.codigos_proveedor()
returns table (material_id uuid, proveedor text, sku text)
language sql stable security definer set search_path = ''
as $$
  select mp.material_id, p.nombre, mp.sku
  from public.material_proveedores mp
  join public.proveedores p on p.id = mp.proveedor_id
  where mp.sku is not null and trim(mp.sku) <> '' and auth.uid() is not null
  order by mp.material_id, p.nombre, mp.sku
$$;
revoke all on function public.codigos_proveedor() from public, anon;
grant execute on function public.codigos_proveedor() to authenticated;
