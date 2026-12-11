# App de escritorio para Windows (Tauri + Rust)

Programa de Windows con núcleo en **Rust** que muestra las mismas pantallas que la web. Usa la **misma nube de Supabase**: mismos usuarios, datos, permisos y tiempo real. Lo que se registra en la PC aparece al instante en la web y en los teléfonos, y al revés.

## Cómo está hecha

- **Tauri 2:** el núcleo en Rust abre una ventana con WebView2 (el motor de Edge que ya trae Windows 10 y 11) y carga la app desde dentro del programa. No depende de Cloudflare para abrir.
- **Rust** se encarga de lo que el navegador no puede hacer bien en una PC:
  - **Guardar Excel con «Guardar como»** de Windows, y abrirlo después con un botón.
  - **Una sola ventana:** si se abre el programa otra vez, enfoca la que ya está abierta.
  - **Recordar el tamaño y la posición** de la ventana.
  - **Abrir enlaces externos** en el navegador predeterminado.
- **Sin service worker:** los archivos ya vienen en el programa instalado. Sin internet abre y avisa «Sin conexión», igual que la web, y no registra nada hasta que vuelve la señal.
- **Enlaces de correo** (invitación y restablecer contraseña): abren la **web** (`VITE_URL_WEB`), porque Supabase solo acepta direcciones conocidas. Después, la persona entra en el programa con su correo y contraseña.

## Estructura

```
src-tauri/
  tauri.conf.json      ventana, CSP, instalador (.msi y .exe) en español
  capabilities/        permisos mínimos que la interfaz puede usar
  src/lib.rs           arranque y plugins
  src/archivos.rs      guardar y abrir el Excel
  src/info.rs          versión del programa
  icons/               íconos generados desde public/icono-512.png (npx tauri icon); los de la PWA salen de scripts/generar-iconos.py
                       instalador-encabezado.bmp e instalador-lateral.bmp: logo de CALCO en el instalador (scripts/generar-imagenes-instalador.py)
src/escritorio/        detección del escritorio, guardar archivo, aviso «Archivo guardado»
.github/workflows/escritorio.yml   compila el instalador en GitHub
docs/escritorio/       contrato y briefs del trabajo entre IAs
```

## Comandos

Requisitos en la PC de desarrollo:

- Node 22.
- Rust estable (`rustup`).
- *Build Tools* de Visual Studio 2022 con «Desarrollo de escritorio con C++».
- WebView2, que ya viene en Windows 11.

```powershell
npm run escritorio:dev     # abre la ventana de escritorio con recarga en caliente (usa .env.local: Supabase local)
npm run escritorio:build   # compila el instalador con .env.nube.local (Supabase en la nube)
```

Los instaladores quedan en:

- `src-tauri\target\release\bundle\msi\` (el `.msi`).
- `src-tauri\target\release\bundle\nsis\` (el `.exe`, que instala solo para el usuario actual y no pide administrador).

**En GitHub:** *Actions → «Instalador de escritorio (Windows)» → Run workflow* (o subir una etiqueta `escritorio-v0.1.0`). El instalador queda como artefacto `instalador-windows` durante 14 días. Necesita los secretos `SUPABASE_URL` y `SUPABASE_ANON_KEY`, que ya existen, y la variable `URL_WEB` en *Settings → Secrets and variables → Actions → Variables*.

## Reparto del trabajo entre IAs

Ver `docs/escritorio/00-contrato.md`. Claude planificó, integró y revisó; Grok hizo el núcleo en Rust, Kimi adaptó la interfaz y Antigravity hizo el flujo de GitHub y la revisión de seguridad. Codex no participó porque había alcanzado el límite de uso del plan.

## Seguridad

Antigravity revisó la app (`docs/escritorio/revision-seguridad.md`): 0 hallazgos graves, 4 medios y 5 bajos, todos corregidos menos uno, aceptado como riesgo:

- La interfaz no tiene permisos de plugins ni de `core`: solo puede llamar a los 4 comandos propios.
- Rust solo abre fotos de comprobantes de Supabase y solo los Excel que guardó en la misma sesión. Valida nombres de Windows y que el contenido sea un `.xlsx`, y no sobrescribe sin confirmación.
- La CSP bloquea `object`, `base` y `frame-ancestors`.
- **Riesgo aceptado (B3):** la CSP permite `*.supabase.co` y no solo el proyecto de la demo, para que el mismo instalador sirva con otro proyecto (por ejemplo, el de producción). Ante una inyección de código podría enviar datos a otro proyecto de Supabase. Se puede cerrar fijando el host del proyecto cuando haya un solo entorno.

## Pendiente

- **Firma de código:** sin un certificado de firma, Windows SmartScreen muestra «Windows protegió tu PC» la primera vez. Para la demo basta tocar *Más información → Ejecutar de todas formas*. Para uso real conviene un certificado de firma (su costo hay que verificarlo).
- **Actualizaciones automáticas** (`tauri-plugin-updater`): hoy cada versión nueva se instala encima de la anterior. El actualizador necesita firmar las versiones y un lugar donde publicarlas (Fase 2).

## Ícono que no cambia después de actualizar

Si el menú Inicio o el escritorio siguen mostrando un ícono viejo, la app instalada es de una versión anterior: instala el instalador nuevo encima (no hace falta desinstalar). Si aun así se ve el ícono anterior, es la caché de íconos de Windows: cierra sesión y vuelve a entrar, o ejecuta `ie4uinit.exe -show`.
