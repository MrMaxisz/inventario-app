# Informe Codex · Presupuesto por nivel o frente

8 de diciembre de 2026 · Rama `fase-4-presupuesto-frentes` · Base `e43f2ab`

El sandbox de Windows denegó la escritura en `supabase/migrations/`. La implementación se preparó en una copia del árbol de la rama y se entrega en `03-codex-presupuesto-por-frente.patch`, incluido este informe.

## Archivos cambiados

| Archivos | Cambio |
|---|---|
| `supabase/migrations/20261208000200_presupuesto_frentes.sql` | Crea `frente_montos`, valida el proyecto, audita la asignación y la publica en tiempo real. La consulta protegida calcula el estado por frente y agrupa las compras y entradas sin destino en «Sin frente». |
| `pruebas/30_pruebas_presupuesto_frentes.sql`, `pruebas/correr_pruebas.sh` | Agregan 30 comprobaciones al corredor. Cubren permisos, bitácora, consistencia del proyecto, asignación, compras parciales, consumo, reversiones, compras urgentes y entradas sin línea de requisición. |
| `src/presupuesto/Presupuesto.tsx`, `src/presupuesto/PresupuestoFrentes.tsx` | Agregan la sección bajo las partidas, con edición en línea, totales, comparación, avisos, estado vacío y exportación a Excel. |
| `src/presupuesto/api.ts`, `src/lib/useCambiosEnVivo.ts`, `src/lib/database.types.ts` | Conectan la tabla y la consulta con el cliente tipado, refrescan los datos al guardar y escuchan cambios de frentes y asignaciones. |
| `src/ayuda/contenido.tsx`, `docs/03-modelo-de-datos.md`, `docs/04-matriz-de-permisos.md`, `docs/05-flujos.md` | Explican las columnas, los permisos y el recorrido de los montos desde la requisición hasta el consumo. |

## Verificación

| Comprobación | Resultado |
|---|---|
| TypeScript | Cero diagnósticos en `tsconfig.app.json` y `tsconfig.node.json` con el compilador 5.9.3 del proyecto. Windows denegó ejecutar `npm.cmd`. |
| Compilación | La API de Vite 7.3.8 compiló con la configuración del proyecto y emitió 52 salidas. Se comprobó que generó `dist/index.html` y `dist/sw.js`. |
| Migraciones y pruebas SQL | Todas las migraciones aplicaron en PostgreSQL 17.5 desechable mediante PGlite, con el mismo stub de Supabase del corredor. Pasaron los 203 casos de flujos, los 17 de niveles y frentes y los 30 nuevos. Antes de aplicar la migración, la prueba nueva falló porque faltaba `frente_montos`. Se verificó que la tabla quedó en la publicación de tiempo real. |
| `npm run db:reset`, `npm run db:pruebas`, `npm run db:tipos` | Windows denegó ejecutar `npm.cmd` y Docker. `bash -n` validó el corredor. Quedan pendientes el reset con Supabase local, la prueba de concurrencia del corredor y la regeneración oficial de tipos. Los tipos del parche se actualizaron a partir de la migración. |
| Navegador | Queda pendiente el recorrido real con Supabase local, incluidos móvil, teclado y la descarga del Excel, en la verificación de Antigravity. |

La prueba asigna $1,000 a Nivel 1. Con la requisición aprobada, $200 quedan por comprar y el saldo proyectado es $800. Al registrar la orden, los $200 pasan a comprometido. Una entrada parcial mueve $80 a ejecutado y deja $120 comprometidos. La salida registra $30 consumidos y la devolución reduce ese valor a $20. El saldo proyectado permanece en $800. Revertir la entrada descuenta los $80 ejecutados y repone los $200 comprometidos.

## Decisiones y preguntas abiertas

- Residente y Bodeguero quedan excluidos del presupuesto por frente, incluso si tienen «ver costos» para otros datos del proyecto. La bitácora de asignaciones aplica la misma restricción de lectura.
- «Consumido» toma salidas y devoluciones asociadas a un frente. Las operaciones de compra sin frente conservan su propio renglón en el corte y en los totales.
- La app captura el precio al registrar la orden de compra. Para verificar «Por comprar» con una requisición aprobada, la prueba prepara el precio en la base local antes de llamar a la operación de compra. ¿Quién debe poder guardar un precio en una línea aprobada desde la app?
