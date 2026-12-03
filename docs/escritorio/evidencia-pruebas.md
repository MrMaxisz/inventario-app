# Evidencia de pruebas · app de escritorio (03/12/2026)

Hechas por Claude con el instalador ya compilado (`npm run escritorio:build`). Para revisar desde fuera, el programa se abrió con el depurador de WebView2 (`WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=--remote-debugging-port=9333`), que sirve solo para probar.

## Compilación

| Comando | Resultado |
|---|---|
| `npm run escritorio:build` | `.msi` de 3.38 MiB y `.exe` de 2.32 MiB |
| `cargo fmt --check` / `cargo clippy --all-targets -- -D warnings` | sin diferencias ni avisos (Grok) |
| `cargo test` | 20 pasadas, 0 fallidas |
| `npx tsc -b` y `npm run build` (web) | sin errores; la PWA de la web sigue igual (37 archivos en caché) |
| `npx yaml-lint .github/workflows/escritorio.yml` | correcto (Antigravity) |

## Dentro del programa

| Prueba | Resultado |
|---|---|
| Abre en la pantalla de ingreso (`http://tauri.localhost/ingresar`) | ✅ (ver `captura-ingreso.png`) |
| Detecta que es el escritorio | ✅ |
| Sin service worker | ✅ 0 registros |
| No muestra «Instala la app» | ✅ |
| `info_app` | ✅ `{"version":"0.1.0","plataforma":"windows"}` |
| Llega a Supabase con la CSP | ✅ (HTTP 401 con una clave falsa: la conexión no está bloqueada) |
| Abrir una ruta que no guardó (`notepad.exe`) | ✅ rechazado |
| Guardar con `..\` en el nombre | ✅ rechazado |
| Guardar un nombre reservado (`CON.xlsx`) | ✅ rechazado |
| Guardar contenido vacío | ✅ rechazado |
| Guardar algo que no es Excel | ✅ rechazado |
| Abrir `https://atacante.com/x.supabase.co/...` | ✅ rechazado |
| Abrir una ruta con `../` fuera de `comprobantes` | ✅ rechazado |
| Llamar a `plugin:opener` desde JS (`file://`) | ✅ rechazado por permisos |
| Leer un archivo con `plugin:fs` | ✅ rechazado por permisos |
| Abrir el programa dos veces | ✅ sigue un solo proceso |

## Falta probar (necesita a una persona)

- Ingresar con un usuario de demo (requiere la contraseña de demo).
- **Exportar a Excel:** debe abrir el «Guardar como», mostrar el aviso «Guardado en…» y abrir el archivo con «Abrir».
- Tocar una foto de comprobante: debe abrir en el navegador.
- Instalar con el `.msi` y con el `.exe` (SmartScreen avisará porque no está firmado).
- Cerrar y volver a abrir: la ventana recuerda tamaño y posición.
