# Ronda de endurecimiento y acceso de invitado (10/12/2026)

Responde a la auditoría hecha con Fable 5.2 (ver `docs/evidencia/2026-12-09-auditoria-fable/evaluacion-claude.md`, puntos 2 a 6). El usuario pidió además un acceso de invitado para que Fable pueda recorrer la app por dentro.

## Qué cambió

| Tema | Cambio | Dónde |
|---|---|---|
| Cabeceras HTTP | Content-Security-Policy obligatoria, más Cross-Origin-Opener-Policy y Cross-Origin-Resource-Policy. Supabase se permite con el comodín `*.supabase.co`, así que no hay que tocarla al pasar a las cuentas de la empresa. | `public/_headers` |
| 2FA del admin | `es_admin()` exige siempre una sesión verificada (aal2). Un admin sin 2FA ve primero la pantalla «Activa la verificación en dos pasos» y no puede desactivarla. | migración `20261210000100`, `src/auth/ActivarDosPasos.tsx`, `src/cuenta/MiCuenta.tsx` |
| Invitado | Botón «Entrar como invitado (solo lectura)», visible solo con `VITE_DEMO=true`. La Edge Function `entrar-invitado` (solo con el secreto `INVITADO_HABILITADO=true`) crea un usuario temporal, de solo lectura con costos en todos los proyectos, que no aparece en listas de usuarios ni de equipo y no envía sugerencias. Se borra a las 24 horas. Máximo 30 invitados nuevos por hora. | `supabase/functions/entrar-invitado`, migración, `src/auth/IniciarSesion.tsx`, `src/layout/BarraSuperior.tsx` |
| Doble envío | Cada formulario que registra movimientos manda una clave en la cabecera `x-clave-envio`. Si la misma clave llega dos veces, la base rechaza la segunda y da el número del movimiento ya guardado. | migración (disparador en `movimientos`), `src/lib/claveEnvio.ts` y 5 formularios |
| Material repetido | En salidas, devoluciones, traslados y ajustes no se acepta el mismo material con la misma unidad dos veces. Las entradas y la carga inicial sí lo aceptan, porque copian una factura o una hoja. | `interno.validar_lineas` |
| Pantalla de acceso | Subtítulo con qué es la app, aviso «Entorno de demostración · datos ficticios», botón «Mostrar» contraseña y cursor inicial en el correo. | `src/auth/IniciarSesion.tsx` |
| Revisión automática | GitHub Actions corre tipos, compilación y las pruebas SQL en cada push. `npm audit` es solo informativo. | `.github/workflows/ci.yml` |

## Decisiones

- **El invitado no usa el ingreso anónimo de Supabase.** Se probó primero: Auth lo rechaza si el registro público está cerrado («Signups not allowed»), y abrirlo dejaría a cualquiera crearse una cuenta con correo. Por eso lo crea la Edge Function con la clave del servidor, y el registro sigue cerrado.
- **Auth guarda `app_metadata` en un segundo paso**, después de crear el usuario. Por eso, además del disparador al crear, otro disparador marca al invitado cuando llega esa marca. Solo la clave del servidor puede escribir `app_metadata`.
- **La clave de envío va en una cabecera, no como parámetro.** Así cubre todas las funciones que crean movimientos sin cambiar sus firmas. Se verificó que la nube acepta la cabecera (CORS).
- **CSP obligatoria desde el primer día, sin modo «solo reporte».** Se probó con `wrangler pages dev`, que aplica `_headers`, recorriendo inicio, movimientos con foto, reporte con descarga de Excel, Mi cuenta y la activación de 2FA (QR en `data:`). No hubo bloqueos en la consola.

## Pruebas

- `npm run db:pruebas`: 229 verificaciones de base en el último archivo, 0 fallas. Las 26 nuevas están en `pruebas/70_pruebas_endurecimiento.sql`. La prueba de dos salidas simultáneas sigue bien.
- `npm run typecheck` y `npm run build`: sin errores.
- Navegador, local, con la CSP activa:
  - el invitado entra, ve los proyectos y los costos, no puede registrar, descarga Excel, y su Mi cuenta solo muestra sus proyectos;
  - el admin local sin 2FA ve la pantalla obligatoria; al activarla con un código válido entra con sus permisos;
  - la lista de usuarios no muestra invitados;
  - el mismo envío mandado dos veces: el primero se guarda y el segundo se rechaza con el número de movimiento.

## Publicado en la nube (10/12/2026)

1. `npx supabase db push --linked`: migración `20261210000100` aplicada. Se verificó la columna `es_invitado` y los dos disparadores nuevos.
2. `npx supabase functions deploy entrar-invitado --no-verify-jwt` y el secreto `INVITADO_HABILITADO=true`.
3. `npm run publicar`: la demo sirve la CSP, COOP y CORP.
4. Revisión en la demo real: el invitado entra, ve los proyectos, la foto del comprobante carga desde Supabase y no hay bloqueos en la consola.

El admin de la nube ya tenía 2FA activa, así que el cambio no lo dejó fuera.

La primera corrida de GitHub Actions falló en las pruebas de base: postgres todavía se estaba inicializando. `pruebas/correr_pruebas.sh` ahora espera el segundo aviso de «listo».

## No se hizo (queda para después)

- Costo de devoluciones enlazado a la salida original.
- Pruebas de interfaz con Playwright.
- ESLint.
- Dominio propio y marca.
- Escaneo QR.
- Entorno de staging.
- Telemetría de errores.
- Revocar tokens al instante al desactivar a alguien (hoy la base ya bloquea sus escrituras y la app lo saca al cambiar de pantalla).
