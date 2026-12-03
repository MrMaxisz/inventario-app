# Revisión de seguridad · app de escritorio (Tauri 2)

Revisión estática del código integrado para la app de escritorio de Windows (núcleo en Rust, capacidades de Tauri, CSP e integración en la interfaz).

**Alcance revisado:** `src-tauri/tauri.conf.json`, `src-tauri/capabilities/default.json`, `src-tauri/Cargo.toml`, `src-tauri/src/**`, `src/escritorio/**`, puntos de integración (`src/lib/excel.ts`, `src/lib/fotos.ts`, `src/lib/supabase.ts`, `src/lib/useCambiosEnVivo.ts`, `src/movimientos/DetalleMovimiento.tsx`, `src/auth/**`, `src/usuarios/api.ts`, `src/main.tsx`, `package.json` y `.github/workflows/escritorio.yml`).

**Resumen ejecutivo:**

| Gravedad | Cantidad |
|---|---|
| Alta | 0 |
| Media | 4 |
| Baja | 5 |

No se encontraron vulnerabilidades de gravedad alta (ni ejecución arbitraria de comandos, ni lectura/escritura arbitraria de archivos sin intervención del usuario, ni exposición de claves privadas). Los hallazgos se concentran en endurecer el principio de mínimo privilegio en los *capabilities*, acotar el alcance de enlaces externos, evitar sobrescrituras silenciosas de archivos `.xlsx` y completar directivas de la CSP.

---

## Hallazgos

### Media

#### M1. Alcance demasiado amplio en `opener:allow-open-url` (`https://**`) y validación superficial en JS

- **Archivo y líneas:**
  - `src-tauri/capabilities/default.json:8-11`
  - `src/escritorio/escritorio.ts:24-28`
- **Problema:**
  - `default.json` permite abrir cualquier dirección `https://**` desde JavaScript. Sin embargo, el único uso en toda la app está en `src/movimientos/DetalleMovimiento.tsx:40` para abrir fotos firmadas de Supabase Storage (`https://<proyecto>.supabase.co/storage/v1/object/sign/comprobantes/...`).
  - Si alguna vez hubiera un XSS en el WebView, un atacante podría abrir cualquier sitio `https://` arbitrario en el navegador del usuario (phishing, descarga de binarios o exfiltración por parámetros de URL aprovechando cookies del navegador).
  - Además, en `tauri-plugin-opener 2.7.3` (`scope.rs`), la comprobación de `url` usa `glob::Pattern::matches` con `require_literal_separator = false` (no parsea la URL). Por eso, incluso un patrón con comodín en el host como `https://*.supabase.co/**` coincidiría con URLs maliciosas como `https://atacante.com/x.supabase.co/`.
  - En `src/escritorio/escritorio.ts:25`, la guarda `if (!url.startsWith('https:')) return;` tampoco valida formato de URL ni el origen esperado (aceptaría cadenas como `https:algo` o cualquier host).
- **Corrección propuesta:**
  - **Opción recomendada:** quitar `opener:allow-open-url` de `src-tauri/capabilities/default.json` y crear un comando Rust específico (por ejemplo, `abrir_comprobante(url: String)`) que parsee la URL (p. ej. con el crate `url`), verifique que el esquema es `https`, que no tiene usuario/contraseña (`username`/`password`), que el host es el de Supabase esperado (o un subdominio válido de `.supabase.co` con ruta `/storage/v1/object/sign/comprobantes/`) y llame a `aplicacion.opener().open_url(url, None::<&str>)`.
  - **Alternativa si se mantiene el permiso en `default.json`:** sustituir `"https://**"` por el host concreto del proyecto sin comodín en el dominio (p. ej. `"https://<ref-proyecto>.supabase.co/storage/v1/object/sign/comprobantes/*"`) y endurecer `abrirEnlaceExterno` en `src/escritorio/escritorio.ts:24-28` usando `new URL(url)` para exigir `u.protocol === 'https:'` y comprobar que `u.origin` coincide con `new URL(import.meta.env.VITE_SUPABASE_URL).origin`.

---

#### M2. Permisos sobrantes en `capabilities/default.json` (`core:default` y `window-state:allow-restore-state`)

- **Archivo y líneas:** `src-tauri/capabilities/default.json:7,12`
- **Problema:**
  - **`window-state:allow-restore-state` (línea 12):** `tauri-plugin-window-state 2.5.1` restaura y guarda la geometría de la ventana automáticamente desde Rust (en `.on_window_ready` y `RunEvent::Exit`). La interfaz nunca invoca `plugin:window-state|restore_state`, así que exponer ese comando a JS es innecesario.
  - **`core:default` (línea 7):** expande 9 paquetes completos de permisos IPC hacia JS (`core:path:default`, `core:event:default`, `core:window:default`, `core:webview:default`, `core:app:default`, `core:image:default`, `core:resources:default`, `core:menu:default`, `core:tray:default`), cuando el frontend solo llama a los tres comandos propios (`guardar_archivo`, `abrir_archivo_guardado`, `info_app`), los cuales no requieren `core:default`. En particular:
    - `core:path:default` expone utilidades como `resolve_directory` que revelan rutas locales y el nombre de usuario de Windows a JS.
    - `core:menu:default` y `core:tray:default` exponen la creación/modificación de menús nativos e íconos de bandeja desde JS.
    - `core:image:default` habilita `allow-from-path`; hoy no es explotable porque `tauri` en `src-tauri/Cargo.toml:20` no activa las features `image-ico` ni `image-png`, pero habilitaría lectura de imágenes locales arbitrarias sin alcance si alguien activara alguna de esas features más adelante.
- **Corrección propuesta:**
  - Eliminar `"window-state:allow-restore-state"` y `"core:default"` de `src-tauri/capabilities/default.json`. Dejar únicamente los permisos realmente llamados desde JS (o `[]` si `abrirEnlaceExterno` pasa a comando Rust). Si alguna necesidad futura exige eventos o lectura de ventana desde JS, habilitar solo el permiso puntual (p. ej. `core:event:allow-listen`), nunca `core:default`.

---

#### M3. Sobrescritura silenciosa de archivos `.xlsx` existentes al forzar la extensión después del diálogo

- **Archivo y líneas:** `src-tauri/src/archivos.rs:64,105,144-149`
- **Problema:**
  - `elegir_ruta` abre «Guardar como» y, tras confirmar el usuario, aplica `forzar_xlsx_en_ruta(ruta)` (`archivos.rs:105,144-149`).
  - Si la persona escribe un nombre con otra extensión (por ejemplo `existencias.csv` o `existencias.txt`), Windows solo pide confirmación de sobrescritura si existe `existencias.csv`. Luego Rust reescribe la ruta a `existencias.xlsx` y `std::fs::write(&ruta, &contenido)` (`archivos.rs:64`) sobrescribe un `existencias.xlsx` previo **sin pedir confirmación**.
  - Además, `extension != "xlsx"` (línea 145) distingue mayúsculas y minúsculas, por lo que `reporte.XLSX` también se reescribe.
- **Corrección propuesta:**
  - En `forzar_xlsx_en_ruta`, comparar la extensión sin distinguir mayúsculas (`extension.eq_ignore_ascii_case("xlsx")`).
  - Si la ruta devuelta por el diálogo tuvo que modificarse para terminar en `.xlsx` y el archivo resultante ya existe en disco (`ruta_ajustada.exists()`), devolver un error en español (p. ej. `"Ya existe un archivo con ese nombre (.xlsx). Elige otro nombre o escribe la extensión .xlsx."`) en lugar de sobrescribirlo silenciosamente.

---

#### M4. Faltan directivas no heredadas en la CSP (`base-uri`, `form-action`, `frame-ancestors`, `object-src`)

- **Archivo y líneas:** `src-tauri/tauri.conf.json:26-33`
- **Problema:**
  - En el estándar CSP, `default-src: 'self'` **no** cubre `base-uri`, `form-action` ni `frame-ancestors`. Ante una inyección de HTML, la falta de `base-uri` permitiría alterar rutas relativas con `<base href="...">` y la falta de `form-action` permitiría enviar formularios (como credenciales) hacia un dominio externo.
  - Además, `object-src` queda heredando `'self'` en lugar de estar deshabilitado con `'none'`.
- **Corrección propuesta:**
  - Añadir explícitamente en `app.security.csp` dentro de `src-tauri/tauri.conf.json`:
    - `"object-src": "'none'"`
    - `"base-uri": "'none'"`
    - `"form-action": "'self'"` (o `'none'`, ya que los formularios se manejan con `onSubmit` en React)
    - `"frame-ancestors": "'none'"`

---

### Baja

#### B1. Validación incompleta de nombres de archivo de Windows en `nombre_prohibido`

- **Archivo y líneas:** `src-tauri/src/archivos.rs:108-142`
- **Problema:**
  - `nombre_prohibido` (líneas 128-130) solo bloquea `/`, `\` y `..`. No rechaza `:` (rutas relativas a unidad como `C:archivo.xlsx` o flujos alternos NTFS `archivo.xlsx:oculto`), caracteres de control (`\0`, `\r`, `\n`), caracteres inválidos en Windows (`< > " | ? *`) ni nombres reservados de dispositivo (`CON`, `PRN`, `AUX`, `NUL`, `COM1`–`COM9`, `LPT1`–`LPT9`, incluso con extensión `.xlsx`).
  - Aunque el nombre solo se sugiere al diálogo «Guardar como» y el usuario debe confirmar, conviene rechazar nombres inválidos antes de pasarlos a la API de Windows.
- **Corrección propuesta:**
  - Ampliar `nombre_prohibido` para rechazar `c.is_control()`, cualquiera de `<>:"|?*` y los nombres reservados de Windows (comparando el nombre base sin extensión en mayúsculas y sin espacios/puntos finales).

---

#### B2. Defensa en profundidad en `guardar_archivo` y `abrir_archivo_guardado` (cabecera ZIP, ruta canónica e IPC)

- **Archivo y líneas:**
  - `src-tauri/src/archivos.rs:28-41,49,64,75-83`
  - `src/escritorio/escritorio.ts:13`
- **Problema:**
  - `guardar_archivo` valida el tamaño (`1` a `50 MiB`), pero escribe cualquier arreglo de bytes aunque no sea un `.xlsx` válido (los libros `.xlsx` son archivos ZIP que comienzan por `PK\x03\x04`). Si el WebView estuviera comprometido, podría escribir contenido arbitrario en disco con extensión `.xlsx` y luego abrirlo con el shell del sistema.
  - En `abrir_archivo_guardado` (`archivos.rs:75-83`), tras validar `estado.permite(&ruta)`, se pasa a `open_path` la cadena `ruta` recibida desde JS en lugar de la ruta canónica almacenada en el estado, y no se comprueba que el destino siga siendo un archivo regular `.xlsx` (y no un enlace simbólico o carpeta creada tras borrar el archivo).
  - Además, pasar `contenido` como `number[]` en JSON (`escritorio.ts:13` → `Vec<u8>` en `archivos.rs:49`) hace que `serde_json` deserialice toda la carga en memoria antes de ejecutar `validar_contenido` (`archivos.rs:52`) con una expansión aproximada de 3–4× en RAM, y `std::fs::write` se ejecuta directamente en el hilo *async* sin `spawn_blocking`.
- **Corrección propuesta:**
  - Comprobar `contenido.starts_with(b"PK\x03\x04")` en `validar_contenido`.
  - Cambiar `ArchivosGuardados::permite` para devolver la ruta canónica guardada (`Option<PathBuf>`), comprobar con `std::fs::symlink_metadata` que es un archivo regular (`is_file()`) con extensión `.xlsx`, y pasar esa ruta a `open_path`.
  - Mover `std::fs::write` a `spawn_blocking`. A futuro (ajustando el contrato), considerar IPC binario (`tauri::ipc::Request` / `Uint8Array`) para validar el tamaño antes de copiar los bytes.

---

#### B3. Comodín `*.supabase.co` en `connect-src` e `img-src` de la CSP

- **Archivo y líneas:** `src-tauri/tauri.conf.json:30,32`
- **Problema:**
  - Permitir `https://*.supabase.co` y `wss://*.supabase.co` hace que la app funcione con cualquier proyecto de Supabase sin fijar el identificador en el archivo de configuración, pero ante un XSS permitiría exfiltrar datos o tokens hacia un proyecto gratuito de Supabase controlado por un atacante (`https://atacante.supabase.co`).
  - Nota adicional sobre `style-src: 'self' 'unsafe-inline'` (línea 29): se verificó que hoy sí se requiere por el estilo en línea de la barra de progreso en `src/inicio/Inicio.tsx:115` (`style={{ width: ... }}`).
- **Corrección propuesta:**
  - Si los instaladores de producción siempre apuntan al mismo proyecto de Supabase, sustituir `*.supabase.co` por el subdominio concreto del proyecto (o inyectarlo al compilar desde `VITE_SUPABASE_URL` para no dejar la URL en el repositorio). Si se decide mantener el comodín por portabilidad entre entornos, dejar constancia como riesgo aceptado.

---

#### B4. Respaldo a `http://tauri.localhost/restablecer` si falta o es inválida `VITE_URL_WEB`

- **Archivo y líneas:**
  - `src/escritorio/escritorio.ts:55-59`
  - `.github/workflows/escritorio.yml:41-43`
- **Problema:**
  - Si `VITE_URL_WEB` no se definió al compilar el instalador, `urlRestablecer()` cae a `window.location.origin` (`http://tauri.localhost`), dirección que no está en las *Redirect URLs* de Supabase. Tampoco comprueba que `VITE_URL_WEB` use esquema `https://`.
  - En `.github/workflows/escritorio.yml:41-43`, la falta de `URL_WEB` solo imprime `::warning::` y permite completar el instalador con enlaces de correo rotos.
- **Corrección propuesta:**
  - En `urlRestablecer()`, validar `VITE_URL_WEB` con `new URL(web)` exigiendo `protocol === 'https:'`.
  - Evaluar que `.github/workflows/escritorio.yml` falle (o exija confirmación explícita) cuando falte `URL_WEB` o no empiece con `https://` al compilar instaladores de lanzamiento.

---

#### B5. Dependencia JS sin usar (`@tauri-apps/plugin-dialog`) y versiones sin `=` en `Cargo.toml`

- **Archivo y líneas:**
  - `package.json:30`
  - `src-tauri/Cargo.toml:17-19`
- **Problema:**
  - `package.json:30` incluye `"@tauri-apps/plugin-dialog": "2.9.0"`, pero el código de `src/` no lo importa porque el diálogo se maneja únicamente desde Rust (y `dialog:*` no está habilitado en los *capabilities*).
  - En `src-tauri/Cargo.toml:17-19`, `serde_json = "1.0"`, `serde = "1.0"` y `log = "0.4"` usan especificación semver abierta (aunque `Cargo.lock` fija las versiones concretas y todos los crates de Tauri sí llevan `=`, el contrato común indica fijar versiones exactas).
- **Corrección propuesta:**
  - Retirar `@tauri-apps/plugin-dialog` de `package.json` si no se usará desde JS y fijar con `=` las tres dependencias restantes de `Cargo.toml` (y usar `--locked` en CI si se busca máxima reproducibilidad).

---

## Lo que se verificó y salió bien

- **Sin claves privadas ni secretos en el código:** se revisaron `src/`, `src-tauri/`, `vite.config.ts`, `package.json` y `.github/workflows/`. No hay claves `service_role`, tokens JWT ni credenciales en el repositorio. El cliente usa solo `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY` (protegida por RLS); `SUPABASE_SERVICE_ROLE_KEY` existe únicamente en el servidor (`supabase/functions/admin-usuarios/index.ts`), detrás de la verificación de administrador (`soy_admin`).
- **Sin permisos de disco ni diálogo expuestos a JS:** `src-tauri/capabilities/default.json` no concede `fs:*`, `dialog:*`, `shell:*`, `opener:allow-open-path` ni `opener:allow-reveal-item-in-dir`.
- **Protección contra rutas arbitrarias en comandos Rust:**
  - `guardar_archivo` siempre abre el diálogo nativo de Windows, valida nombre no vacío (≤ 150 caracteres, sin `/`, `\` ni `..`), fuerza extensión `.xlsx` y limita el tamaño a `1 byte..=50 MiB`.
  - `abrir_archivo_guardado` rechaza cualquier ruta que no haya sido guardada por `guardar_archivo` en la sesión actual y abre con el programa predeterminado (`None`), sin permitir indicar un ejecutable externo.
  - Los errores de E/S se convierten en mensajes genéricos en español (`error_al_guardar`), sin filtrar rutas ni detalles internos del sistema.
- **Bloqueo de esquemas peligrosos y de `openWith` en `tauri-plugin-opener`:**
  - Al omitir `app` en la regla de `opener:allow-open-url`, `tauri-plugin-opener 2.7.3` aplica `Application::Default` (solo permite `with = None`), impidiendo lanzar aplicaciones arbitrarias desde JS.
  - El alcance bloquea esquemas peligrosos (`file://`, `javascript:`, `ms-msdt:`, `http:`, `mailto:`, `tel:`, etc.), incluso si el manejador automático de clics del plugin (`init-iife.js`) interceptara un enlace.
  - El único `<a target="_blank">` de toda la interfaz (`src/movimientos/DetalleMovimiento.tsx:35-45`) incluye `rel="noreferrer"` e intercepta el clic en escritorio para usar `abrirEnlaceExterno`.
- **CSP funcional con Supabase y fotos locales:**
  - `script-src: 'self'` (sin `'unsafe-inline'` ni `'unsafe-eval'`).
  - `connect-src` permite correctamente IPC de WebView2 (`ipc:`, `http://ipc.localhost`), REST, Auth, Edge Functions y Storage (`https://*.supabase.co`) y Realtime (`wss://*.supabase.co`).
  - `img-src` permite compresión/vista previa local (`blob:`), imágenes `data:` y URLs firmadas de comprobantes (`https://*.supabase.co`).
  - `font-src: 'self' data:` funciona sin peticiones externas porque `src/index.css:21-22` usa solo tipografías del sistema.
- **Buena higiene del entorno de escritorio y CI:**
  - `withGlobalTauri`, `assetProtocol` y la feature `devtools` no están activados (en *release* no se expone `window.__TAURI__` ni DevTools).
  - `tauri-plugin-log` solo se carga en `cfg!(debug_assertions)` (`src-tauri/src/lib.rs:32-38`).
  - `tauri-plugin-single-instance` ignora los argumentos recibidos de segundas instancias (`_argumentos`, `_directorio`) y solo enfoca la ventana `main` (`src-tauri/src/lib.rs:17-21`).
  - `info_app` expone solo versión y sistema operativo (`src-tauri/src/info.rs:10-16`).
  - El instalador NSIS usa `installMode: "currentUser"` (`src-tauri/tauri.conf.json:56`), sin requerir privilegios de administrador.
  - En `src/` no hay `dangerouslySetInnerHTML`, `innerHTML`, `eval` ni `new Function`; `AvisoArchivoGuardado.tsx` muestra la ruta como texto plano de React y los imports de Tauri en `src/escritorio/escritorio.ts` son dinámicos.
  - `.github/workflows/escritorio.yml` utiliza `permissions: contents: read`, acciones fijadas a versión mayor y verifica los secretos obligatorios sin imprimir sus valores.
