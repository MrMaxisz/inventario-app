-- =============================================================================
-- Migración 9 · Preguntas y sugerencias del personal
-- Cualquier usuario activo envía una pregunta, una sugerencia o un problema
-- desde «Ayuda». Cada quien ve solo los suyos; el administrador ve todos y
-- responde. No se borran: quedan como historia.
-- =============================================================================

create type public.tipo_sugerencia as enum ('pregunta', 'sugerencia', 'problema');

create table public.sugerencias (
  id             bigint generated always as identity primary key,
  usuario_id     uuid not null default auth.uid() references public.perfiles (id),
  tipo           public.tipo_sugerencia not null,
  mensaje        text not null check (length(trim(mensaje)) between 5 and 2000),
  respuesta      text check (respuesta is null or length(trim(respuesta)) between 1 and 2000),
  respondida_por uuid references public.perfiles (id),
  respondida_en  timestamptz,
  creado_en      timestamptz not null default now()
);
comment on table public.sugerencias is
  'Preguntas, sugerencias y problemas que envía el personal desde «Ayuda». Responde el administrador.';
create index sugerencias_usuario on public.sugerencias (usuario_id, creado_en desc);
create index sugerencias_sin_respuesta on public.sugerencias (creado_en desc) where respuesta is null;

-- Quién, cuándo y quién respondió lo pone la base, no la persona.
create or replace function interno.sugerencia_antes()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    perform interno.exigir(interno.usuario_activo(), 'Tu usuario está desactivado', '42501');
    perform interno.exigir(
      (select count(*) from public.sugerencias s
        where s.usuario_id = auth.uid() and s.creado_en > now() - interval '1 day') < 20,
      'Ya enviaste 20 mensajes hoy. Escribe de nuevo mañana o habla con el administrador.');
    new.usuario_id := auth.uid();
    new.creado_en := now();
    new.respuesta := null;
    new.respondida_por := null;
    new.respondida_en := null;
  else
    perform interno.exigir(interno.es_admin(), 'Solo el administrador responde', '42501');
    new.respuesta := nullif(trim(new.respuesta), '');
    new.respondida_por := case when new.respuesta is null then null else auth.uid() end;
    new.respondida_en := case when new.respuesta is null then null else now() end;
  end if;
  return new;
end;
$$;

create trigger sugerencia_antes
  before insert or update on public.sugerencias
  for each row execute function interno.sugerencia_antes();

-- Privilegios: Supabase da todo a las tablas nuevas; se quita y se da lo justo.
revoke all on public.sugerencias from anon, authenticated;
grant select on public.sugerencias to authenticated;
grant insert (tipo, mensaje) on public.sugerencias to authenticated;
grant update (respuesta) on public.sugerencias to authenticated;

alter table public.sugerencias enable row level security;
create policy sugerencias_leer on public.sugerencias for select to authenticated
  using (usuario_id = (select auth.uid()) or interno.es_admin());
create policy sugerencias_crear on public.sugerencias for insert to authenticated
  with check (usuario_id = (select auth.uid()) and interno.usuario_activo());
create policy sugerencias_responder on public.sugerencias for update to authenticated
  using (interno.es_admin()) with check (interno.es_admin());
