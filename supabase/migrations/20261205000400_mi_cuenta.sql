-- =============================================================================
-- Migración 16 · Mi cuenta (Fase 2).
--
-- Cada persona ya podía cambiar su nombre y su teléfono (permiso de columna y
-- política perfiles_editar_propio). Esto limpia esos datos al guardarlos y
-- agrega mi_verificacion(): si la persona tiene la verificación en dos pasos
-- activa y si la sesión actual está verificada. La contraseña y el 2FA los
-- maneja Supabase Auth; la base nunca ve contraseñas ni secretos.
-- =============================================================================

create or replace function interno.perfil_antes()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  new.nombre := regexp_replace(trim(coalesce(new.nombre, '')), '\s+', ' ', 'g');
  new.telefono := nullif(trim(new.telefono), '');
  if new.nombre = '' then
    raise exception 'Escribe tu nombre';
  end if;
  if length(new.nombre) > 120 then
    raise exception 'El nombre es demasiado largo (máximo 120 caracteres)';
  end if;
  if new.telefono is not null and length(new.telefono) > 30 then
    raise exception 'El teléfono es demasiado largo (máximo 30 caracteres)';
  end if;
  return new;
end;
$$;

create trigger perfil_antes
  before insert or update of nombre, telefono on public.perfiles
  for each row execute function interno.perfil_antes();

-- Estado de la verificación en dos pasos de quien pregunta (sin datos del factor).
create or replace function public.mi_verificacion()
returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'activa', exists (select 1 from auth.mfa_factors f where f.user_id = auth.uid() and f.status = 'verified'),
    'sesion_verificada', coalesce(auth.jwt() ->> 'aal', '') = 'aal2',
    'activa_desde', (select min(f.created_at) from auth.mfa_factors f where f.user_id = auth.uid() and f.status = 'verified'))
$$;

revoke all on function public.mi_verificacion() from public, anon;
grant execute on function public.mi_verificacion() to authenticated;
