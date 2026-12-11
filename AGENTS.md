# AGENTS.md — Reglas comunes de inventario-app

Este archivo lo leen todos los agentes (Claude, Codex, Antigravity) antes de tocar el repo.

## Roles

| Agente | Rol | Entrega |
|---|---|---|
| Claude | Líder: plan, briefs, revisión y QA final. Decide qué está "hecho". | Briefs en `docs/handoff/`, revisión |
| Codex | Implementa código y pruebas. | Cambios en la rama del brief + informe en `docs/evidencia/` |
| Antigravity | Verifica en el navegador (flujos, móvil, teclado). | Capturas e informe en `docs/evidencia/` |

Flujo: Claude planifica → Codex implementa → Antigravity verifica → Claude revisa y cierra.
Cada tarea tiene su brief en `docs/handoff/NN-agente-tema.md`. No trabajes fuera de un brief.

## Stack

React 19 + Vite + TypeScript + Tailwind 4, TanStack Query, React Router 7 (data router).
Supabase (Postgres con RLS, funciones `security definer` con `search_path = ''`, esquema `interno` para ayudantes).
Escritorio con Tauri 2. Publicación en Cloudflare Pages.

## Comandos

```bash
npm run dev          # http://localhost:5173 (Supabase local en Docker)
npm run typecheck
npm run build
npm run db:reset     # aplica migraciones y seed en local
npm run db:pruebas   # pruebas SQL de flujos (pruebas/)
npm run db:tipos     # regenera src/lib/database.types.ts
```

## Reglas no negociables

1. Español de El Salvador, trato de "tú", en la interfaz, el código nuevo y los comentarios.
2. No hacer commits, push, merge ni publicar (`npm run publicar`, `supabase db push`, `wrangler`). Claude decide cuándo se sube.
3. No tocar la nube: solo Supabase local.
4. No poner claves en el repo ni imprimirlas. Nunca la service_role en la app.
5. No copiar contraseñas del seed en docs ni informes.
6. Datos de ejemplo claramente ficticios. En docs y datos de ejemplo, el cliente es "la empresa".
7. No inventar reglas de negocio: lo que no esté en el brief se anota como pregunta en el informe.
8. Cada migración nueva es un archivo nuevo en `supabase/migrations/`; nunca editar una migración ya existente.
9. Seguir los patrones existentes (la migración de presupuesto por partidas es la referencia más reciente).
10. Dependencias nuevas solo si el brief lo permite, con versión fija.
