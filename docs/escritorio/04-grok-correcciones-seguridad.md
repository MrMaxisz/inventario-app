# Brief 04 · Grok · Correcciones de seguridad en Rust

Lee `docs/escritorio/00-contrato.md` y `docs/escritorio/revision-seguridad.md` (revisión de Antigravity). Corrige en Rust estos hallazgos. Los de configuración e interfaz los hace Claude en paralelo: no los toques.

## Tarea

1. **M1 · Nuevo comando `abrir_comprobante`**, en `src/archivos.rs` o en un módulo nuevo `src/enlaces.rs`, registrado en `lib.rs`.
   - Recibe `{ url: String }` y devuelve `Result<(), String>`.
   - Parsea con el crate `url` (versión exacta) y exige:
     - esquema `https`;
     - sin usuario ni contraseña;
     - host que termine en `.supabase.co`, comparando el host parseado y no el texto;
     - ruta que empiece con `/storage/v1/object/sign/comprobantes/`.
   - Si cumple, `aplicacion.opener().open_url(url, None::<&str>)`. Si no: `Err("Ese enlace no es una foto de comprobante.")`.
   - La interfaz dejará de usar `plugin:opener|open_url`: Claude quita `opener:allow-open-url` de los capabilities. El plugin `opener` sigue registrado en Rust, porque lo usa `abrir_archivo_guardado`.
2. **M3** en `forzar_xlsx_en_ruta`:
   - Compara la extensión sin distinguir mayúsculas (`eq_ignore_ascii_case`).
   - Si hubo que cambiar la extensión y el `.xlsx` resultante ya existe, devuelve `Err("Ya existe un archivo con ese nombre. Elige otro nombre o escríbelo terminado en .xlsx.")` en lugar de sobrescribir.
3. **B1** en `nombre_prohibido`: rechaza también:
   - caracteres de control;
   - `< > : " | ? *`;
   - los nombres reservados de Windows (`CON`, `PRN`, `AUX`, `NUL`, `COM1`–`COM9`, `LPT1`–`LPT9`), comparando la base sin extensión, en mayúsculas y sin espacios ni puntos finales.
4. **B2:**
   - `validar_contenido` exige que empiece con `PK\x03\x04` (un `.xlsx` es un ZIP). Mensaje: «El archivo no es un libro de Excel válido.»
   - `abrir_archivo_guardado` abre **la ruta guardada en el estado** (canónica), no el texto que manda JS, y comprueba con `symlink_metadata` que sea un archivo regular `.xlsx`.
   - `std::fs::write` va dentro de `spawn_blocking`.
5. **B5:** fija con `=` `serde`, `serde_json` y `log` en `Cargo.toml`, a las versiones que ya están en `Cargo.lock`.
6. **Pruebas nuevas:**
   - `abrir_comprobante`: URL válida; `http`; otro host; `https://atacante.com/x.supabase.co/...`; con usuario y contraseña; ruta fuera de `comprobantes`.
   - Nombres reservados y caracteres inválidos.
   - Contenido sin cabecera ZIP.
   - Extensión `.XLSX`.

   Ajusta las pruebas existentes de contenido para que usen una cabecera ZIP válida.

## Cómo probar

Desde `src-tauri/`, sin errores:

```
cargo fmt --check
cargo clippy --all-targets -- -D warnings
cargo test
```

## No toques

Nada fuera de `src-tauri/Cargo.toml`, `src-tauri/Cargo.lock` y `src-tauri/src/**`. No toques `capabilities/` ni `tauri.conf.json`: eso lo hace Claude.
