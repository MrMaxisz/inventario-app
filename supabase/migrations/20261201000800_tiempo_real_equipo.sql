-- =============================================================================
-- Migración 8 · Tiempo real del equipo
-- Si el admin cambia el rol o los permisos de alguien, su app se entera al
-- instante (p. ej. deja de ver montos al quitarle «ver costos»).
-- Realtime respeta RLS: solo avisa a quien ve el equipo de ese proyecto.
-- =============================================================================
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.proyecto_miembros;
  end if;
end;
$$;
