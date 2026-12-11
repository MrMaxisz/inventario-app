-- =============================================================================
-- Correo y teléfono de las personas: solo por public.contactos()
-- =============================================================================
-- La revisión del 10/12/2026 encontró que un invitado veía en «Equipo» el correo
-- y el teléfono de todo el equipo. RLS filtra filas, no columnas, así que se quita
-- el permiso de leer esas dos columnas directo de la tabla y se entregan con una
-- función que decide qué puede ver cada quien:
--   · cualquiera ve los suyos;
--   · un invitado no ve los de nadie más;
--   · nadie ve los de un invitado (salvo él mismo).
-- Los nombres siguen visibles como antes (movimientos, requisiciones, bodega…).

revoke select on public.perfiles from anon, authenticated;
grant select (id, nombre, es_admin, activo, creado_en, es_invitado) on public.perfiles to authenticated;

create or replace function public.contactos(p_ids uuid[])
returns table (id uuid, correo text, telefono text)
language sql stable security definer set search_path = ''
as $$
  select p.id, p.correo, p.telefono
  from public.perfiles p
  where p.id = any (p_ids)
    and interno.usuario_activo()
    and (
      p.id = (select auth.uid())
      or (not interno.es_invitado((select auth.uid())) and not p.es_invitado)
    );
$$;
comment on function public.contactos(uuid[]) is
  'Correo y teléfono de las personas pedidas que quien llama puede ver. Un invitado solo ve los suyos.';
revoke all on function public.contactos(uuid[]) from public, anon;
grant execute on function public.contactos(uuid[]) to authenticated;
