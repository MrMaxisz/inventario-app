# Revisión de Claude · Niveles y frentes

8 de diciembre de 2026 · Rama `fase-4-niveles-frentes` · Estado: **hecho** (pendiente de commit)

## Integración

- Codex no pudo escribir en el repo por el sandbox de Windows y entregó un parche. Se aplicó sin conflictos (23 archivos).
- Los tipos se regeneraron con `npm run db:tipos` en lugar de los escritos a mano. Las columnas de material de `estado_frentes` salen como no nulas en los tipos, pero la pantalla filtra las filas sin material, así que no hay riesgo.

## Comprobaciones

| Comando | Resultado |
|---|---|
| `npm run db:reset` | Aplica `20261208000100_frentes.sql` y el seed sin errores |
| `npm run db:pruebas` | 220 comprobaciones, 0 fallas; la prueba de concurrencia pasa |
| `npm run typecheck` | Sin errores |
| `npm run build` | Compila |
| Verificación de Antigravity | 11 de 11 puntos pasan (ver `informe-antigravity.md`) |

## Observaciones de Antigravity resueltas

1. El porcentaje de consumo se partía en dos líneas a 375 px: se agregó `whitespace-nowrap` (`src/frentes/Frentes.tsx`). Comprobado: una sola línea.
2. La columna nueva del kardex hacía que "Saldo" se saliera del recuadro a 1280 px: el frente ahora va bajo "Documento / destino" (`src/inventario/Material.tsx`). Comprobado: el ancho de la tabla cabe sin desplazamiento.

## Preguntas abiertas para la validación

- ¿Cómo se registran las devoluciones que llegan después de desactivar su frente?
- ¿Los reportes deben conservar el nombre que tenía el frente cuando se hizo el movimiento?
