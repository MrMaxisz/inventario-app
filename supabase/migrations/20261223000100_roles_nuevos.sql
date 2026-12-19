-- Roles nuevos por obra (19/12/2026):
--   residente_suplente  cubre al Residente: mismos permisos, pero el encargado de la obra es el Residente.
--   jefe_bodega         manda en la bodega: lo del bodeguero, y además aprueba compras urgentes;
--                       la app le propone «ajustes» (con él aplica los conteos).
-- Van en su propio archivo: un valor nuevo de un enum no se puede usar en la
-- misma transacción en la que se agrega.
--
-- El rol «gerente» se sigue llamando así en la base, pero la app lo muestra
-- como «Supervisor general» (el dueño pidió ese nombre y quitar «Gerente»).
alter type public.rol_proyecto add value if not exists 'residente_suplente' after 'residente';
alter type public.rol_proyecto add value if not exists 'jefe_bodega' before 'bodeguero';
