# Brief 01 · Grok · Núcleo en Rust

Lee primero `docs/escritorio/00-contrato.md`. Trabajas en `src-tauri/`.

## Tarea

1. **`src-tauri/Cargo.toml`:** agrega con versión exacta (la última estable de la serie 2 compatible con `tauri 2.13.0`; revísala con `cargo search` o `cargo add --dry-run`):
   - `tauri-plugin-dialog`
   - `tauri-plugin-opener`
   - `tauri-plugin-single-instance`
   - `tauri-plugin-window-state`

   Fija también `tauri` y `tauri-build` a versión exacta (`=2.x.y`).
2. **Comandos** en módulos propios (por ejemplo `src/archivos.rs` y `src/info.rs`), registrados en `src/lib.rs`, tal como dice el contrato:
   - `guardar_archivo`, async: usa el diálogo de `tauri-plugin-dialog` desde Rust (`app.dialog().file()...blocking_save_file()` en un hilo de bloqueo, o la variante con callback y canal), con el nombre sugerido y el filtro `.xlsx`.
     - Valida el nombre: sin separadores ni `..`, no vacío, máximo 150 caracteres; fuerza `.xlsx`. Rechaza `contenido` vacío o de más de 50 MB.
     - Escribe con `std::fs::write`.
     - Guarda la ruta en un estado (`Mutex<HashSet<PathBuf>>`) para `abrir_archivo_guardado`.
   - `abrir_archivo_guardado`: solo abre rutas del estado, con `tauri_plugin_opener::OpenerExt::opener().open_path(...)`.
   - `info_app`: `app.package_info().version` y `std::env::consts::OS`.
   - Errores en español, como `Err(String)`.
3. **Plugins** en `lib.rs`:
   - `single_instance`, que al abrir de nuevo enfoca y desminimiza la ventana `main`.
   - `window_state`, `dialog` y `opener`.
   - Deja el `tauri-plugin-log` existente solo en modo debug.
4. **`src-tauri/capabilities/default.json`:** permisos mínimos para la ventana `main`:
   - `core:default`.
   - `opener:allow-open-url`, con alcance solo para `https://**`.
   - Lo que pida `window-state` para restaurar.
   - **No** des `fs:*` ni `dialog:*` a JS: el diálogo lo usa Rust.
5. **Pruebas unitarias** (`#[cfg(test)]`) de la validación de nombre y tamaño: nombre válido, con `/`, con `\`, con `..`, vacío, sin extensión (se agrega), extensión distinta (se reemplaza), contenido de 0 bytes y de más de 50 MB.

## Cómo probar

Desde `src-tauri/`, deben pasar sin errores:

```
cargo fmt --check
cargo clippy --all-targets -- -D warnings
cargo test
```

La primera compilación tarda. No corras `tauri build` ni `tauri dev`: eso lo hace Claude al integrar.

## No toques

Nada fuera de `src-tauri/Cargo.toml`, `src-tauri/Cargo.lock`, `src-tauri/src/**` y `src-tauri/capabilities/**`. No cambies `tauri.conf.json`: si crees que hace falta, dilo en el informe.
