-- Ubicación de la obra en el mapa (19/12/2026). La dirección escrita sigue en
-- «ubicacion»; las coordenadas salen de Google Maps (enlace compartido, ubicación
-- del celular o escritas a mano) y sirven para «Abrir en Google Maps» y «Cómo llegar».
-- Los datos del proyecto los edita el administrador (regla proyectos_editar).
alter table public.proyectos
  add column latitud numeric(9, 6),
  add column longitud numeric(9, 6);

alter table public.proyectos add constraint proyectos_coordenadas check (
  (latitud is null) = (longitud is null)
  and (latitud is null or (latitud between -90 and 90 and longitud between -180 and 180)));

comment on column public.proyectos.latitud is 'Latitud de la obra (grados decimales, WGS84), junto con longitud.';
comment on column public.proyectos.longitud is 'Longitud de la obra (grados decimales, WGS84), junto con latitud.';

-- La app solo escribe columnas permitidas una por una (ver 20261201000200_seguridad.sql).
grant insert (latitud, longitud) on public.proyectos to authenticated;
grant update (latitud, longitud) on public.proyectos to authenticated;
