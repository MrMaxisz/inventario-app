# App de escritorio para Windows · contrato común

Lo leen todas las IAs que trabajan en la app de escritorio. **Líder: Claude** (plan, integración, revisión y QA). Rama: `escritorio-tauri`.

## Qué es

La misma app web (React + Vite + Supabase) empaquetada como programa de Windows con **Tauri 2**: núcleo en **Rust**, ventana con WebView2 e instalador `.msi`/`.exe`. Usa la **misma nube de Supabase** que la web y los teléfonos: mismos datos, permisos y tiempo real. Sin internet abre y avisa, igual que la web.

Ya está hecho (no tocar sin pedirlo):

- `src-tauri/` creado con `tauri init`: `tauri.conf.json` (nombre, ventana 1280×820, CSP, instalador en español) e íconos.
- `vite.config.ts`: con `TAURI_ENV_PLATFORM` definido, la PWA (service worker) se desactiva.
- `package.json`: `npm run escritorio:dev` y `npm run escritorio:build`. Versiones de Tauri fijas: CLI y API 2.13.0, plugin-dialog 2.9.0, plugin-opener 2.7.3.

## Reglas para todas las IAs

1. Toca **solo los archivos de tu brief**. Si necesitas otro, dilo en tu informe y no lo cambies.
2. **Nada de git**: ni commit, ni push, ni cambiar de rama. Nada de publicar ni desplegar.
3. **No abras ni imprimas** `.env*`, `supabase/.temp/` ni claves. La app solo usa la clave pública de Supabase; la `service_role` nunca va en la app.
4. Textos en **español de El Salvador**, trato de «tú». No pongas el nombre de la empresa cliente: di «la empresa».
5. No inventes precios ni límites de planes; si mencionas uno, indica que hay que verificarlo.
6. Dependencias con **versión exacta** (sin `^`).
7. Termina con un informe corto: qué cambiaste (archivos), cómo lo probaste (comandos y salida) y qué quedó pendiente.

## Contrato entre Rust y la interfaz

Comandos de Rust (`#[tauri::command]`, registrados en `src-tauri/src/lib.rs`):

| Comando | Argumentos (JS → Rust) | Devuelve | Qué hace |
|---|---|---|---|
| `guardar_archivo` | `{ nombre: string, contenido: number[] }` | `string \| null` | Abre «Guardar como» de Windows con `nombre` sugerido y filtro «Libro de Excel (*.xlsx)». Escribe los bytes. Devuelve la ruta completa, o `null` si la persona cancela. Rechaza nombres con rutas (`/`, `\`, `..`), fuerza la extensión `.xlsx` y rechaza más de 50 MB. |
| `abrir_archivo_guardado` | `{ ruta: string }` | `null` | Abre con el programa predeterminado (Excel) **solo** un archivo que `guardar_archivo` guardó en esta sesión. Cualquier otra ruta da error. |
| `abrir_comprobante` | `{ url: string }` | `null` | Abre en el navegador la foto firmada de un comprobante. Solo `https`, host `*.supabase.co` y ruta `/storage/v1/object/sign/comprobantes/`; cualquier otra URL da error. (Agregado tras la revisión de seguridad, hallazgo M1.) |
| `info_app` | — | `{ version: string, plataforma: string }` | Versión del programa (de `Cargo.toml`/`tauri.conf.json`) y sistema operativo. |

Los errores llegan a JS como **texto en español** (`Err(String)`), listos para mostrarse.

Plugins de Rust: `tauri-plugin-dialog` (lo usa Rust para «Guardar como»), `tauri-plugin-opener` (abre enlaces `https://` en el navegador y el archivo guardado), `tauri-plugin-single-instance` (una sola ventana: si se abre otra vez, enfoca la existente) y `tauri-plugin-window-state` (recuerda tamaño y posición). Los *capabilities* deben ser mínimos: lo que la interfaz llame desde JS y nada más. Tras la revisión de seguridad quedaron **vacíos**: la interfaz solo llama a los comandos propios y los plugins se usan desde Rust.

Detección en la interfaz: `'__TAURI_INTERNALS__' in window`.

Enlaces de correo (invitación y «¿Olvidaste tu contraseña?»): en el escritorio, `redirectTo` y `volver_a` usan `import.meta.env.VITE_URL_WEB` (la dirección pública de la web, p. ej. `https://inventario-demo-f5c.pages.dev`) + `/restablecer`, porque `http://tauri.localhost` no está en las *Redirect URLs* de Supabase.

## Reparto

| IA | Brief | Archivos |
|---|---|---|
| Grok | `01-grok-nucleo-rust.md` | `src-tauri/Cargo.toml`, `src-tauri/src/**`, `src-tauri/capabilities/**` |
| Kimi | `02-kimi-interfaz.md` | `src/escritorio/**` (nuevo), `src/lib/excel.ts`, `src/main.tsx`, `src/pwa/**`, `src/usuarios/api.ts`, `src/auth/**`, `.env.example` |
| Antigravity | `03-antigravity-ci-seguridad.md` | `.github/workflows/escritorio.yml` (nuevo); después, revisión en `docs/escritorio/revision-seguridad.md` |
| Claude | — | Integración, `docs/11-app-escritorio.md`, README, compilación del instalador y pruebas finales |
