# Brief 04 · Antigravity · Verificar presupuesto por nivel o frente

Rama: `fase-4-presupuesto-frentes`. Empieza solo cuando exista `docs/evidencia/2026-12-08-presupuesto-frentes/informe-codex.md`.
Lee `AGENTS.md` primero. No cambies código: solo verifica y reporta.

## Preparación

1. Docker Desktop con Supabase local arriba (`npm run db:start` si hace falta).
2. `npm run db:reset`. Si http://localhost:5173 ya responde, úsalo; si no, `npm run dev` en segundo plano y usa el puerto que indique.
3. Inicia sesión con los usuarios `@demo.test` del seed (`supabase/seed/01_usuarios_local.sql`). No copies la contraseña al informe.
4. Revisa en el seed qué usuario tiene «ver costos» y edita el presupuesto, y cuál aprueba requisiciones; úsalos según corresponda.

## Qué verificar

Preparación de datos (residente): crea "Nivel 1" y "Nivel 2" en "Niveles y frentes".

1. **Gerente con «ver costos»:** en Presupuesto aparece la sección "Por nivel o frente" con los dos frentes. Asigna $1 000.00 a "Nivel 1". El valor se guarda y queda al recargar.
2. **Residente:** crea una requisición con una línea de un material para "Nivel 1" y otra para "Nivel 2". Envíala.
3. **Quien aprueba:** aprueba la requisición y pon precio a la línea de "Nivel 1" (deja sin precio la de "Nivel 2").
4. **Gerente:** "Nivel 1" muestra ese monto en "Por comprar" y el saldo proyectado baja en lo mismo. La línea de "Nivel 2" sin precio se estima con el costo promedio del material en el proyecto (aviso "líneas estimadas" y monto en "Por comprar"); si el material no tiene costo promedio, aparece en cambio el aviso de líneas sin precio. Anota cuál de los dos viste y el monto.
5. **Compras:** marca la requisición como comprada. El monto pasa de "Por comprar" a "Comprometido".
6. **Bodeguero:** registra una entrada parcial de esa línea y una salida con frente "Nivel 1".
7. **Gerente:** la parte recibida aparece en "Ejecutado", el resto sigue en "Comprometido", la salida aparece en "Consumido" y el saldo proyectado cuadra: asignado − ejecutado − comprometido − por comprar.
8. Asigna a "Nivel 1" un monto menor que lo gastado: el saldo aparece en alerta con "Se pasa por $X" y nada se bloquea.
9. Totales y la línea que compara lo asignado por frente con el total de materiales de las partidas.
10. **Residente y bodeguero:** no ven la sección ni ningún monto.
11. Exportación a Excel de la tabla, si la página la ofrece.
12. Vista móvil (375 px) y teclado (editar el monto asignado solo con Tab/Enter).
13. Consola del navegador sin errores.

## Entrega

`docs/evidencia/2026-12-08-presupuesto-frentes/informe-antigravity.md` con cada punto como Pasa / Falla, los montos que viste en cada paso, capturas en la misma carpeta y los pasos exactos de cada falla.
