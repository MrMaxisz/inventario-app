# Revisión de Claude — Bloque 4: transporte, recepción y diferencias

Fecha: 08/12/2026 · Rama: `fase-4-recepcion` · Brief: `docs/handoff/07-codex-recepcion-transporte.md`

## Resultado

**Hecho**, con tres correcciones propias (abajo).

| Verificación | Resultado |
|---|---|
| `npm run db:reset` | OK (migraciones 0400 y 0500 aplican sobre base limpia) |
| `npm run db:tipos` | Regenerados desde la base local (no se usaron los tipos escritos a mano) |
| `npm run db:pruebas` | 0 fallas en los 6 archivos; `50_pruebas_recepcion.sql` agrega 36 verificaciones |
| `npm run typecheck` | Sin errores |
| `npm run build` | OK |

## Prueba en navegador (localhost, usuarios `*@demo.test`)

1. **Transporte**: el menú solo muestra Inicio, Por recoger y Ayuda. Inicio indica «Por recoger: 1 requisición».
   La tarjeta muestra OC, fecha requerida, proveedor con teléfono, código, descripción interna,
   «El proveedor lo llama: …» y la cantidad pendiente. **No aparece ningún monto.**
   «Marcar recogido» con nota guarda y muestra «Última recolección · Transporte Demo · fecha».
   Por URL directa a Inventario ve la pantalla vacía: la base no le entrega datos.
2. **Bodega**: al elegir REQ-0002 se cargan las líneas de la OC con la cantidad pendiente precargada y
   la descripción del proveedor. Al bajar de 15 a 12 se abre solo «Diferencia con la OC» con tipo
   «Faltante». Con foto de comprobante y nota, guarda; la entrada queda «Por revisar» y muestra la
   tabla de diferencias. Bodega no ve montos.
3. **Compras**: ve el costo (🔑), deja comentario y «Marcar revisada»; queda «Revisada» con autor y fecha.
4. **Residente**: Inicio muestra «Llegó material» (REQ-0002, recibido 12 u) y «Todavía falta … 3 u».
5. **Teléfono (375 px)**: Por recoger sin desbordes horizontales.

## Correcciones de Claude

1. **Sintaxis de migración**: el parche venía con delimitadores `$` sueltos (se perdió un `$` al pasar por
   PowerShell). Se corrigió a `$$` en cuatro funciones.
2. **Estado de la tarjeta de Por recoger**: la etiqueta mostraba el *modo* de transporte («Hay que recoger»)
   aun después de recoger, lo que confunde a Transporte. Se agregó a `por_recoger` la columna
   `recogido_sin_recibir` (hay una recolección posterior a la última entrada de esa requisición) y la
   tarjeta muestra «Recogido · falta recibir en bodega» mientras sea cierto. Tras una entrada parcial
   vuelve a «Hay que recoger» por lo que falta. Se cubrió en `50_pruebas_recepcion.sql`.
3. **Columna «Pedido» en diferencias**: guardaba lo pendiente al momento de la entrada (15), mientras la
   línea de arriba decía «la OC pedía 40 u». Se renombró a «Esperado», con una nota al pasar el cursor.

## Pendiente o para decidir

- Transporte puede abrir rutas de otros módulos por URL; ve pantallas vacías, sin datos. No es fuga,
  pero se podría redirigir a Por recoger.
- Preguntas abiertas para el sábado: ¿Transporte necesita la dirección del proveedor? ¿Quién más,
  además de Compras y gerente, revisa las diferencias?
- No publicado en la nube: la demo tiene migraciones hasta 20261208000200.
