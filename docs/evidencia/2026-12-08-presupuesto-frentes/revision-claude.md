# Revisión de Claude · Presupuesto por nivel o frente

8 de diciembre de 2026 · Rama `fase-4-presupuesto-frentes`

## Falla 1 (bloqueante): corregida

- **Causa:** en `TablaPartidas` (vista de tarjetas para celular, que también se monta en escritorio), la condición `editando === f.partida_id` daba `true` en la fila «Sin partida», porque las dos partes valen `null`. Se montaba `FormPartida` con esa fila y `fila.partida_id!.slice(0, 8)` rompía la pantalla.
- **Origen:** el fallo ya existía antes del bloque 2, en la pantalla de partidas. Aparece en cualquier proyecto que tenga movimientos o requisiciones sin partida. Las verificaciones anteriores no lo detectaron porque no tenían esa fila.
- **Corrección:** `src/presupuesto/Presupuesto.tsx` ahora usa `f.partida_id && editando === f.partida_id`.
- **Comprobación en el navegador** (`gerente@demo.test`, DEMO-A, con los datos que dejó Antigravity):
  - La pantalla abre en escritorio y a 375 px, sin errores de consola en esa carga.
  - Se asignaron $1,000.00 a «Nivel 1» y el monto se guardó.
  - Fila «Nivel 1»: Asignado $1,000.00, Ejecutado $100.00, Comprometido $100.00, Por comprar $0.00, Saldo proyectado $800.00, Consumido $28.91. Coincide con lo que esperaba Antigravity: 1,000 − 100 − 100 − 0 = 800.
  - «Nivel 2» muestra «1 línea sin precio». Es la línea que se compró sin precio en la OC.
  - A 375 px la página no se desborda a lo ancho: la tabla se desplaza dentro de su contenedor.
- `npm run typecheck` pasa.

## Falla 2 (no hay campo de precio al aprobar): decisión de diseño, no es un defecto

En el flujo actual, el precio se registra al crear la orden de compra. Por eso «Por comprar» se estima con el costo promedio del material (líneas estimadas) y avisa cuando una línea no tiene precio. Pedir el precio al aprobar es una función nueva y queda como pregunta para la validación del sábado: ¿quien aprueba conoce el precio en ese momento?

## Reverificación de los puntos bloqueados (Claude, en el navegador)

- **Punto 8:** al bajar «Nivel 1» a $150.00 aparece «Se pasa por $50.00» (150 − 100 − 100) y no bloquea nada.
- **Punto 11:** «Exportar frentes a Excel» genera `presupuesto-frentes-DEMO-A-2026-12-08.xlsx` (3.6 KB, tipo xlsx), sin errores en la consola.
- **Punto 12:** se probó con el teclado: el foco en el monto, luego `Enter`, abre el campo «Monto asignado a Nivel 1 en dólares», y `Enter` guarda. Vista a 375 px revisada.
- **Puntos 4 y 5:** la estimación de «Por comprar» y el paso de una línea a «Comprometido» los cubren las pruebas SQL (234 pasan). En pantalla, «Nivel 1» muestra Comprometido $100.00 después de la OC.
- **Punto 9:** DEMO-A no tiene partidas, así que no se mostró la línea que compara con el total de materiales de las partidas. Queda para la próxima verificación con partidas cargadas.
