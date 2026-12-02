-- =============================================================================
-- Migración 6 · Latido para evitar que el plan gratuito pause el proyecto por
-- inactividad. Lo llama una tarea programada de GitHub Actions (.github/workflows).
-- No lee ni devuelve datos.
-- =============================================================================
create or replace function public.latido()
returns boolean
language sql stable set search_path = ''
as $$ select true $$;

revoke all on function public.latido() from public;
grant execute on function public.latido() to anon, authenticated;
