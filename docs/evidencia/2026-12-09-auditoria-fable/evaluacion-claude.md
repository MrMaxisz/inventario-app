# Evaluación de Claude: auditoría técnica y de UX hecha con Fable 5.2

Fecha: 09/12/2026. La auditoría original es un PDF de 15 páginas que el usuario guardó fuera del repo. Fable revisó la pantalla de acceso pública y el repositorio en GitHub. **No entró a la app**, así que su sección 7 (UX interior) se basa en suposiciones.

Cada hallazgo se contrastó con el código de la rama `fase-4-cierre`.

| # | Hallazgo de Fable | Veredicto | Lo que muestra el código |
|---|---|---|---|
| 1 | Falta Content-Security-Policy | **Válido** | `public/_headers` no tiene CSP ni COOP/CORP. |
| 2 | MFA opcional para administradores | **Válido** | `interno.es_admin()` exige aal2 solo si ya hay un factor verificado. |
| 3 | Desactivar no cierra sesiones | **Parcial** | La base bloquea las escrituras y `RequiereSesion` saca al usuario en el siguiente cambio de pantalla. Lo que falta es revocar los tokens de inmediato. |
| 4 | Credenciales de admin compartidas en un chat | **Válido y urgente** | La contraseña del admin de la nube se compartió con un servicio externo. Hay que cambiarla. |
| 5 | Las devoluciones usan el costo promedio vigente | **Válido, impacto moderado** | `interno.aplicar_linea` usa el promedio cuando no recibe costo. En costo promedio es un método aceptado, pero enlazar con la salida original es más exacto. |
| 6 | Real, estimado y pendiente no separados en la interfaz | **Mayormente resuelto** | Hay rótulos «estimado» en entradas, movimientos, reportes, inventario, cierre y precios pagados. Falta revisar el tablero. |
| 7 | Sin idempotencia en las RPC de escritura | **Parcial** | Los botones se desactivan mientras guardan, lo que evita el doble clic. No hay clave de envío para reintentos de red. |
| 8 | Líneas duplicadas del mismo material | **Válido, bajo** | Ni la UI ni la RPC lo impiden. El saldo queda bien igual. |
| 9 | Límites numéricos sin documentar | Válido, bajo | — |
| 10 | Sin pruebas de frontend | **Válido** | Solo hay pruebas SQL (`db:pruebas`). |
| 11 | Sin matriz automatizada de RLS | **Parcial** | Las pruebas SQL ya verifican permisos por rol en cada bloque. No hay una matriz genérica que detecte una tabla nueva sin política. |
| 12 | Sin integración continua | **Parcial** | Hay workflows de respaldo, escritorio y anti-pausa, pero ninguno corre typecheck, build ni pruebas. |
| 13 | Sin linter ni formato | **Válido** | No hay ESLint ni Prettier. |
| 14 | El acceso no explica qué es ni ofrece demo | Válido | Solo importa si se muestra a terceros. |
| 15 | Dominio, marca y metadatos | Válido, posterior | El dominio propio depende de decisiones de la empresa. |
| 16 | Accesibilidad del formulario de acceso | **Mayormente falso** | Ya tiene `<label>`, `type="email"` y `autocomplete`. Faltan «mostrar contraseña» y foco inicial. |
| 17 | Formularios móviles y escaneo QR | Parcial | La app ya está pensada para teléfono. El escaneo QR sería una función nueva. |
| 18 | Estados de espera y errores | Mayormente resuelto | Ya hay «Guardando», mensajes traducidos (`errores.ts`) y enlace al movimiento creado. |
| 19 | Actualización de la PWA | Válido, bajo | `registerType: 'prompt'`. |
| 20 | Entornos, backups y telemetría | **Parcial** | Hay respaldo semanal cifrado (`respaldo.yml`, `docs/12-respaldos.md`). Faltan staging separado y telemetría; aplican antes de producción. |

## Propuesta: ronda de endurecimiento

Cambios baratos y de alto valor, en este orden:

1. **Usuario, hoy:** cambiar la contraseña del admin de la nube y no compartir credenciales con herramientas externas.
2. **Cabeceras de seguridad:** CSP en modo reporte (con Supabase https/wss y Storage), además de COOP y CORP.
3. **MFA obligatorio para administradores:** `es_admin()` exige aal2 siempre y el admin sin factor ve primero la pantalla para configurarlo.
4. **CI en cada push:** typecheck, build y `db:pruebas`.
5. **Clave de envío** en las RPC de movimientos y rechazo de líneas duplicadas.
6. **Acceso:** botón «mostrar contraseña», foco inicial y aviso «Entorno de demostración · datos ficticios».

Se dejan para después:
- costo de devoluciones;
- pruebas Playwright;
- ESLint;
- dominio y marca;
- escaneo QR;
- staging;
- telemetría;
- revocar tokens al desactivar.

## Estado al 10/12/2026

Los puntos 2 a 6 están hechos, junto con un acceso de invitado para que Fable recorra la app por dentro. El detalle está en `docs/evidencia/2026-12-10-endurecimiento/revision-claude.md`. El punto 1 (cambiar la contraseña del admin de la nube) le toca al usuario.
