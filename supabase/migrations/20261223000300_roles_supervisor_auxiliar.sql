-- Más roles por obra (19/12/2026):
--   supervisor  supervisa en campo con los permisos del residente, sin ser el encargado de la obra.
--   auxiliar    con los permisos del técnico.
-- (El «Supervisor general» es otro rol: en la base se llama «gerente».)
alter type public.rol_proyecto add value if not exists 'supervisor' after 'residente_suplente';
alter type public.rol_proyecto add value if not exists 'auxiliar' after 'tecnico';
