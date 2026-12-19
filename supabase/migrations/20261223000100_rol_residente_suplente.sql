-- Rol nuevo por obra (19/12/2026): residente_suplente cubre al Residente.
-- Tiene los mismos permisos, pero el encargado de la obra es el Residente.
-- Va en su propio archivo: un valor nuevo de un enum no se puede usar en la
-- misma transacción en la que se agrega.
--
-- El rol «gerente» se sigue llamando así en la base, pero la app lo muestra
-- como «Supervisor general» (el dueño pidió ese nombre y quitar «Gerente»).
alter type public.rol_proyecto add value if not exists 'residente_suplente' after 'residente';
