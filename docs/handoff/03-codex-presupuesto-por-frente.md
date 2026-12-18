# Brief 03 · Codex · Presupuesto por nivel o frente (Fase 4, bloque 2)

Rama: `fase-4-presupuesto-frentes` (ya creada, sale de `fase-4-niveles-frentes`). No hagas commits.

## Por qué

En la reunión del 7/12/2026 se pidió ver el presupuesto asignado, el gasto real y el saldo por proyecto **y por nivel o área**, distinguir las compras parciales por etapa del material que falta comprar, y proyectar el saldo al cierre.
El bloque 1 ya liga cada línea de requisición y cada salida a un frente (`requisicion_lineas.frente_id`, `movimientos.frente_id`). El presupuesto existe por partida (`20261206000100_presupuesto_partidas.sql`, función `estado_partidas`). Este bloque agrega el corte por frente.

Partida y frente son dos cortes independientes: la partida dice **qué** (acometida, iluminación) y el frente dice **dónde** (Nivel 1). El monto por frente es opcional y no tiene que sumar lo mismo que las partidas: la pantalla muestra la diferencia como dato, sin bloquear.

## Entorno (importante)

En la ejecución anterior, el sandbox de Windows no te dejó escribir en las carpetas existentes del repo ni usar npm o Docker. Si vuelve a pasar, no pierdas tiempo: trabaja en una copia y deja **un solo parche** en la raíz del repo, `03-codex-presupuesto-por-frente.patch`, que incluya también tu informe. Claude lo aplica y corre `db:reset`, `db:pruebas`, `db:tipos`, typecheck y build.

## Qué construir

### 1. Base de datos — migración nueva `supabase/migrations/20261208000200_presupuesto_frentes.sql`

- Tabla `public.frente_montos`: `frente_id` (pk, references `frentes` on delete cascade), `proyecto_id`, `materiales_usd numeric(14,2) not null default 0 check (>= 0)`, `actualizado_en`, `actualizado_por`.
  Igual que `partida_montos`: la ven solo quienes tienen «ver costos» (`interno.puede_ver_costos`) y la editan quienes pasan `interno.edita_presupuesto`. Trigger que valide que `proyecto_id` coincide con el del frente. Auditoría y tiempo real como en `partida_montos`.
- Función `public.estado_presupuesto_frentes(p_proyecto uuid)` (security definer, exige «ver costos» igual que `estado_partidas`). Una fila por frente del proyecto, más una fila «Sin frente» si tiene montos distintos de cero:
  `frente_id, frente, tipo, orden, activo, asignado_usd, ejecutado_usd, comprometido_usd, por_comprar_usd, consumido_usd, saldo_proyectado_usd, lineas_sin_precio`.
  - `asignado_usd`: `frente_montos.materiales_usd` (0 si no hay).
  - `ejecutado_usd`: valor (`movimiento_lineas_costo.valor`) de las líneas de entrada que vienen de una línea de requisición con ese frente (`movimiento_lineas.requisicion_linea_id` → `requisicion_lineas.frente_id`), menos sus reversiones. Mismo criterio que el `ejecutado` de `estado_partidas`, agrupando por línea en vez de por requisición. Entradas y compras urgentes sin línea de requisición van a «Sin frente».
  - `comprometido_usd`: lo comprado y aún no recibido: `greatest(interno.pendiente_linea_requisicion(rl.id), 0) * rp.precio_unitario_base` de líneas con ese frente en requisiciones `comprada`. Las compras urgentes pendientes van a «Sin frente».
  - `por_comprar_usd`: líneas con ese frente en requisiciones `aprobada` que tengan precio en `requisicion_precios`: `cantidad_base * precio_unitario_base`.
  - `lineas_sin_precio`: líneas con ese frente en `aprobada` o `comprada` sin precio (no entran en los montos; la pantalla avisa).
  - `consumido_usd`: valor de las salidas con ese frente (`movimientos.frente_id`), neto de reversiones y devoluciones con frente, usando `movimiento_lineas_costo`. Es informativo: muestra cuánto del material ya se instaló.
  - `saldo_proyectado_usd = asignado_usd - ejecutado_usd - comprometido_usd - por_comprar_usd`.
  - Redondeo a 2 decimales como en `estado_partidas`. `grant execute` solo a `authenticated`.
- Si al desactivar un frente tiene monto, se conserva (solo deja de ofrecerse en selectores).

### 2. Pruebas SQL — `pruebas/30_pruebas_presupuesto_frentes.sql`, agregado al corredor

- Un residente o bodeguero no puede leer `frente_montos` ni llamar a `estado_presupuesto_frentes`; el gerente con «ver costos» sí; el gerente sin «ver costos» no.
- Un monto con `proyecto_id` distinto al de su frente se rechaza.
- Flujo con números: frente con 1 000.00 asignado; requisición aprobada con una línea de ese frente con precio → aparece en `por_comprar_usd`; al pasar a `comprada` se mueve a `comprometido_usd`; tras una entrada parcial, la parte recibida pasa a `ejecutado_usd` y el resto queda comprometido; una salida con ese frente aparece en `consumido_usd`; una reversión de la entrada la descuenta. `saldo_proyectado_usd` cuadra en cada paso.
- Una línea sin precio cuenta en `lineas_sin_precio` y no en los montos.
- Las pruebas existentes siguen pasando.

### 3. Interfaz

En la página de Presupuesto (`src/presupuesto/Presupuesto.tsx`), solo para quien ve costos:
- Sección nueva "Por nivel o frente" debajo de las partidas (o pestañas "Por partida" / "Por nivel o frente" si la página ya es larga; elige lo más simple y consistente con lo que hay).
- Tabla por frente en su orden: Asignado (editable en línea para quien edita el presupuesto), Ejecutado, Comprometido, Por comprar, Saldo proyectado, y Consumido aparte o con menos peso (es informativo).
- Saldo proyectado negativo en estilo de alerta con el texto "Se pasa por $X" (solo avisa, no bloquea), igual que el aviso de máximo de compras de las partidas.
- Aviso si hay líneas sin precio: "N líneas sin precio no entran en el cálculo".
- Fila de totales y, si hay montos asignados por frente, una línea con la diferencia entre el total asignado por frente y el total de materiales de las partidas ("Los frentes suman $X; las partidas, $Y").
- Estado vacío si el proyecto no tiene frentes: enlace a "Niveles y frentes".
- Exportación a Excel de esta tabla si la página ya exporta las partidas (mismo mecanismo).
- Ayuda: un párrafo en la sección de presupuesto explicando cada columna.

Nada de esto lo ve el residente ni el bodeguero. La página "Niveles y frentes" no cambia.

### 4. Documentación

Actualiza `docs/03-modelo-de-datos.md`, `docs/04-matriz-de-permisos.md` y `docs/05-flujos.md`.

## Criterios de aceptación

- typecheck, build, `db:reset` y `db:pruebas` pasan (los corre Claude si tu entorno no puede).
- Con el gerente: asigna $1 000 a "Nivel 1", y el flujo requisición aprobada → comprada → entrada parcial → salida muestra los montos que espera la prueba SQL.
- Residente y bodeguero no ven la sección ni los montos.

## Entrega

`docs/evidencia/2026-12-08-presupuesto-frentes/informe-codex.md` (dentro del parche si no puedes escribir): archivos cambiados y por qué, qué pudiste correr y qué no, decisiones y preguntas abiertas.
