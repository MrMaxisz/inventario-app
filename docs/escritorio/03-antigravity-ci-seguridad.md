# Brief 03 · Antigravity · Compilación en GitHub y revisión de seguridad

Lee primero `docs/escritorio/00-contrato.md`. Tu rol en el proyecto es **verificar**. Tienes dos partes.

## Parte A · Flujo de GitHub Actions (ahora)

Crea **`.github/workflows/escritorio.yml`**: compila el instalador de Windows en GitHub.

- **Disparadores:**
  - `workflow_dispatch`, manual.
  - `push` de etiquetas `escritorio-v*`.
- **Equipo y herramientas:**
  - `runs-on: windows-latest`, con `permissions: contents: read`.
  - Node 22 con `actions/setup-node`, caché de npm.
  - Rust estable con `dtolnay/rust-toolchain@stable`.
  - Caché de Cargo con `Swatinem/rust-cache`, `workspaces: src-tauri`.
  - Fija **cada acción a una versión mayor concreta** (`@v4`, etc.), nunca `@main`.
- **Pasos:** `npm ci` y luego `npx tauri build`, con estas variables de entorno desde los secretos que ya existen en el repo:
  - `VITE_SUPABASE_URL: ${{ secrets.SUPABASE_URL }}`
  - `VITE_SUPABASE_ANON_KEY: ${{ secrets.SUPABASE_ANON_KEY }}`
  - `VITE_URL_WEB: ${{ vars.URL_WEB }}` (variable del repositorio, no secreto).
- **Resultado:** sube como artefacto (`actions/upload-artifact`) los archivos de `src-tauri/target/release/bundle/msi/*.msi` y `src-tauri/target/release/bundle/nsis/*.exe`, con nombre `instalador-windows` y retención de 14 días.
- **Antes de compilar:** un paso que falle con un mensaje claro en español si falta `SUPABASE_URL` o `SUPABASE_ANON_KEY`, sin imprimir sus valores.
- **Comentarios:** en español, cortos, al inicio del archivo: para qué sirve y cómo correrlo.

**Cómo probar:** valida la sintaxis YAML, por ejemplo con `npx --yes yaml-lint .github/workflows/escritorio.yml` o con un parser de Node. No hagas push ni corras el flujo.

**No toques** nada más que `.github/workflows/escritorio.yml`.

## Parte B · Revisión de seguridad (después, cuando Claude te avise)

Revisa `src-tauri/tauri.conf.json` (CSP), `src-tauri/capabilities/**`, `src-tauri/src/**` y `src/escritorio/**`. Busca, entre otras cosas:

- Permisos de más.
- Comandos que acepten rutas arbitrarias.
- CSP demasiado abierta o que rompa Supabase (REST, Realtime por `wss`, Storage con URLs firmadas, `blob:` para fotos).
- Enlaces que puedan abrir esquemas peligrosos.
- Claves en el código.

Escribe el informe en **`docs/escritorio/revision-seguridad.md`**:

- Hallazgos con gravedad (alta, media o baja), archivo y línea, y la corrección propuesta.
- Al final, una lista de lo que verificaste y salió bien.

No corrijas el código tú: solo el informe.
