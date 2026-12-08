# Brief 02 · Antigravity · Verificar niveles y frentes

Rama: `fase-4-niveles-frentes`. Empieza solo cuando exista `docs/evidencia/2026-12-08-niveles-frentes/informe-codex.md`.
Lee `AGENTS.md` primero. No cambies código: solo verifica y reporta.

## Preparación

1. Docker Desktop abierto con Supabase local (`npm run db:start` si no está arriba).
2. `npm run db:reset`. Si http://localhost:5173 ya responde, úsalo; si no, `npm run dev` en segundo plano y usa el puerto que indique.
3. Abre la app en el navegador e inicia sesión con los usuarios `@demo.test` del seed (`supabase/seed/01_usuarios_local.sql`). No copies la contraseña al informe.

## Qué verificar

Con el usuario **residente**:
1. Entra a un proyecto activo → menú "Niveles y frentes". Revisa el estado vacío.
2. Crea "Nivel 1" (tipo nivel) y "Nivel 2". Cambia el orden. Desactiva "Nivel 2" y vuelve a activarlo.
3. Crea una requisición con dos líneas: una para "Nivel 1" y otra sin frente. Envíala.

Con el usuario **gerente** (o quien apruebe): aprueba la requisición.

Con el usuario **bodeguero**:
4. Confirma que ve "Niveles y frentes" pero no puede crear ni editar.
5. Registra una entrada del material y luego una salida parcial con frente "Nivel 1".

Otra vez con el **residente**:
6. En "Niveles y frentes" → "Nivel 1": pedido, salido y pendiente deben cuadrar con lo registrado. La barra de avance debe coincidir.
7. El frente aparece en el detalle de la salida, en el detalle de la requisición, en el kardex del material y en el reporte de movimientos (y en su Excel si exporta).
8. Un frente desactivado no aparece en el selector de la salida.

En general:
9. Vista móvil (375 px) de la página nueva y del selector en la salida: nada cortado ni encimado.
10. Teclado: se puede crear un frente y elegirlo en la salida solo con Tab/Enter.
11. Consola del navegador sin errores.

## Entrega

`docs/evidencia/2026-12-08-niveles-frentes/informe-antigravity.md` con cada punto como Pasa / Falla, capturas en la misma carpeta, y los pasos exactos de cada falla.
