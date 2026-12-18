# Informe Antigravity · Verificar presupuesto por nivel o frente

8 de diciembre de 2026 · Rama `fase-4-presupuesto-frentes`

Verificación en navegador (Chromium sobre `http://localhost:5173`) contra Supabase local reiniciado con `npm run db:reset` y los usuarios `@demo.test` del seed local (sin copiar contraseñas). Proyecto probado: **Edificio de oficinas · Proyecto Demo A** (`DEMO-A`), con comprobación adicional en `DEMO-B`. No se modificó código ni se hicieron commits ni publicaciones.

> **Resumen ejecutivo:** La verificación detectó una **falla bloqueante en la pantalla de Presupuesto** (`src/presupuesto/Presupuesto.tsx`) que impide abrir `/p/:proyectoId/presupuesto` para cualquier usuario con permiso «ver costos» (`gerente@demo.test`, `compras@demo.test` y `admin@demo.test`) en los proyectos del seed (`DEMO-A` y `DEMO-B`), arrojando `TypeError: Cannot read properties of null (reading 'slice')` en `FormPartida`. Debido a ese bloqueo no fue posible renderizar la sección «Por nivel o frente» ni completar en pantalla los puntos 1, 4, 5 (vista del gerente), 7, 8, 9, 11 y 12. Adicionalmente, en el punto 3 se confirmó la brecha de interfaz señalada por Codex: aprobar una requisición no ofrece campo de precio (el precio solo se captura al registrar la orden de compra).

## Permisos verificados en el seed (`DEMO-A`)

- `gerente@demo.test`: rol `gerente`, `ver_costos = true`, `exportar = true`, `aprobar_requisiciones = false` (edita presupuesto).
- `compras@demo.test`: rol `compras`, `ver_costos = true`, `exportar = true`, `aprobar_requisiciones = true` (aprueba y compra requisiciones).
- `residente@demo.test`: rol `residente`, `ver_costos = false`, `exportar = false` (crea frentes y requisiciones).
- `bodega@demo.test`: rol `bodeguero`, `ver_costos = false`, `exportar = false` (registra entradas y salidas).

## Resumen por punto

| # | Verificación | Resultado | Evidencia |
|---|---|---|---|
| Prep | Residente: crear «Nivel 1» y «Nivel 2» en «Niveles y frentes» | **Pasa** | [00-prep-residente-frentes.png](./00-prep-residente-frentes.png) |
| 1 | Gerente con «ver costos»: sección «Por nivel o frente», asignar $1 000.00 a «Nivel 1» y recargar | **Falla** | [01-falla-crash-presupuesto-gerente.png](./01-falla-crash-presupuesto-gerente.png) |
| 2 | Residente: crear requisición con una línea para «Nivel 1» y otra para «Nivel 2», y enviarla | **Pasa** | [02-residente-requisicion-req0007.png](./02-residente-requisicion-req0007.png) |
| 3 | Quien aprueba (`compras@demo.test`): aprobar requisición y poner precio a «Nivel 1» (sin precio en «Nivel 2») | **Falla** | [03-compras-requisicion-aprobada-sin-campo-precio.png](./03-compras-requisicion-aprobada-sin-campo-precio.png) |
| 4 | Gerente: «Por comprar», saldo proyectado y aviso de líneas estimadas / sin precio | **Falla** (bloqueado por Falla 1) | [01-falla-crash-presupuesto-gerente.png](./01-falla-crash-presupuesto-gerente.png) |
| 5 | Compras marca requisición como comprada; Gerente ve paso de «Por comprar» a «Comprometido» | **Falla** (OC en Compras pasa; vista Gerente bloqueada por Falla 1) | [05a-compras-orden-compra-form.png](./05a-compras-orden-compra-form.png), [05b-compras-requisicion-comprada.png](./05b-compras-requisicion-comprada.png) |
| 6 | Bodeguero: entrada parcial de esa línea y salida con frente «Nivel 1» | **Pasa** | [06a-bodeguero-entrada-parcial.png](./06a-bodeguero-entrada-parcial.png), [06b-bodeguero-salida-nivel1.png](./06b-bodeguero-salida-nivel1.png) |
| 7 | Gerente: Ejecutado, Comprometido, Consumido y cuadre de Saldo proyectado | **Falla** (bloqueado por Falla 1) | [01-falla-crash-presupuesto-gerente.png](./01-falla-crash-presupuesto-gerente.png) |
| 8 | Gerente: asignar monto menor a lo gastado y ver alerta «Se pasa por $X» sin bloqueo | **Falla** (bloqueado por Falla 1) | [01-falla-crash-presupuesto-gerente.png](./01-falla-crash-presupuesto-gerente.png) |
| 9 | Totales y línea que compara lo asignado por frente con el total de materiales de las partidas | **Falla** (bloqueado por Falla 1) | [01-falla-crash-presupuesto-gerente.png](./01-falla-crash-presupuesto-gerente.png) |
| 10 | Residente y bodeguero: no ven la sección ni ningún monto | **Pasa** | [10a-residente-sin-presupuesto.png](./10a-residente-sin-presupuesto.png), [10b-bodeguero-sin-presupuesto.png](./10b-bodeguero-sin-presupuesto.png) |
| 11 | Exportación a Excel de la tabla | **Falla** (bloqueado por Falla 1) | [01-falla-crash-presupuesto-gerente.png](./01-falla-crash-presupuesto-gerente.png) |
| 12 | Vista móvil (375 px) y teclado (`Tab` / `Enter` para editar monto asignado) | **Falla** (bloqueado por Falla 1) | [12-falla-crash-presupuesto-movil-375.png](./12-falla-crash-presupuesto-movil-375.png) |
| 13 | Consola del navegador sin errores | **Falla** | 2 `console.error` por cada visita a `/presupuesto` con «ver costos» |

---

## Fallas encontradas (pasos exactos y diagnóstico)

### Falla 1 (bloqueante) · La pantalla `Presupuesto` falla al cargar cuando existe una fila «Sin partida»

- **Puntos afectados:** 1, 4, 5 (verificación del gerente), 7, 8, 9, 11, 12 y 13.
- **Usuarios y proyectos comprobados:** ocurre para `gerente@demo.test`, `compras@demo.test` y `admin@demo.test` tanto en `DEMO-A` como en `DEMO-B`. No ocurre para `residente@demo.test` ni `bodega@demo.test` porque sin el permiso «ver costos» la pantalla retorna antes de montar `TablaPartidas`.
- **Pasos exactos para reproducir:**
  1. Ejecutar `npm run db:reset` sobre Supabase local con la app en `http://localhost:5173`.
  2. Iniciar sesión con `gerente@demo.test` (o `compras@demo.test` / `admin@demo.test`).
  3. Abrir **Edificio de oficinas · Proyecto Demo A** (`DEMO-A`) o **Nave industrial · Proyecto Demo B** (`DEMO-B`).
  4. Hacer clic en **Presupuesto** en el menú lateral (o navegar directo a `/p/<proyectoId>/presupuesto`), tanto en escritorio (1280 px) como en móvil (375 px).
- **Resultado observado:**
  - En lugar de la pantalla de Presupuesto (partidas y sección «Por nivel o frente»), aparece el fallback de error de React Router: *«No se pudo abrir esta pantalla — Puede que se haya publicado una versión nueva de la app o que se cortara el internet. Recarga para intentarlo de nuevo.»* (ver [01-falla-crash-presupuesto-gerente.png](./01-falla-crash-presupuesto-gerente.png) y [12-falla-crash-presupuesto-movil-375.png](./12-falla-crash-presupuesto-movil-375.png)).
  - En la consola del navegador se registran dos `console.error` en cada carga:
    ```text
    TypeError: Cannot read properties of null (reading 'slice')
        at FormPartida (src/presupuesto/Presupuesto.tsx:215)
    React Router caught the following error during render TypeError: Cannot read properties of null (reading 'slice')
        at FormPartida (src/presupuesto/Presupuesto.tsx:215)
    ```
- **Causa raíz identificada (solo lectura, sin editar código):**
  - En `src/presupuesto/Presupuesto.tsx`, el estado `editando` inicia en `null` (línea 26) y cuando `conPartida` está vacío también se pasa `editando={null}` (línea 105).
  - Tras `npm run db:reset`, el seed `02_datos_demo.sql` corre después de la migración `20261206000100_presupuesto_partidas.sql`, por lo que `DEMO-A` y `DEMO-B` no tienen registros en `public.partidas` y sí tienen movimientos/requisiciones con `partida_id = null`; por eso `estado_partidas` devuelve una fila `sinPartida` con `partida_id: null`. (El mismo fallo ocurriría en cualquier proyecto que tenga partidas y además al menos un movimiento o requisición sin partida.)
  - En `TablaPartidas`, la vista móvil (`<ul className="grid gap-2 md:hidden">`, líneas 131–134) —que React renderiza en el árbol también en escritorio— incluye `sinPartida` y evalúa `editando === f.partida_id`. Como ambos son `null`, `null === null` da `true` y monta `<FormPartida proyecto={proyecto} fila={sinPartida} ... />`.
  - En `FormPartida` (línea 215), `fila.partida_id!.slice(0, 8)` intenta ejecutar `.slice` sobre `null` y derriba toda la ruta `/presupuesto` antes de que `PresupuestoFrentes` llegue a mostrarse.

### Falla 2 (brecha de flujo UI en el punto 3) · No es posible poner precio a una línea en estado «Aprobada» desde la interfaz

- **Puntos afectados:** 3 (y la comprobación del punto 4 con precio explícito antes de comprar).
- **Pasos exactos para reproducir:**
  1. Con `residente@demo.test`, crear y enviar una requisición con dos líneas (`REQ-0007`: `CAB-THHN-12N` para **Nivel 1** y `TUB-EMT-12` para **Nivel 2**).
  2. Iniciar sesión con `compras@demo.test` (único rol con `aprobar_requisiciones = true` en el seed) y abrir `REQ-0007`.
  3. Observar el panel **Qué sigue** antes de aprobar: solo ofrece **Aprobar** y **Rechazar…** (0 campos de precio).
  4. Pulsar **Aprobar**: la requisición cambia a estado **Aprobada** y el panel **Qué sigue** solo muestra el botón **Registrar orden de compra** (0 campos de precio para editar en estado `Aprobada`; ver [03-compras-requisicion-aprobada-sin-campo-precio.png](./03-compras-requisicion-aprobada-sin-campo-precio.png)).
- **Resultado observado:**
  - La aprobación sí funciona (`REQ-0007` pasa a `Aprobada`), pero la interfaz **no permite asignar precio a la línea de «Nivel 1» mientras la requisición sigue en estado «Aprobada»**. Los campos de precio unitario solo aparecen al abrir **Registrar orden de compra** (`marcar_requisicion_comprada`), acción que cambia inmediatamente la requisición a estado `Comprada`.
  - Esto coincide con la pregunta abierta #3 del informe de Codex (`informe-codex.md`).

---

## Detalle y montos observados por punto

- **Preparación (`residente@demo.test`) — Pasa:** En `DEMO-A → Niveles y frentes` se crearon **Nivel 1** (tipo `Nivel`, orden `10`, `Activo`) y **Nivel 2** (tipo `Nivel`, orden `20`, `Activo`), sin errores de consola.
- **Punto 1 (`gerente@demo.test`) — Falla:** Al abrir **Presupuesto** ocurrió la Falla 1 (`No se pudo abrir esta pantalla`). No se mostró la sección «Por nivel o frente» ni fue posible asignar `$1,000.00` a **Nivel 1**.
- **Punto 2 (`residente@demo.test`) — Pasa:** Se creó y envió la requisición `REQ-0007` (*Materiales verificación presupuesto frentes*) con dos líneas:
  - `Cable THHN #12 AWG negro (ficticio)` (`CAB-THHN-12N`): `2 rollos` (`= 200 m`), frente **Nivel 1**.
  - `Tubería EMT 1/2" (ficticio)` (`TUB-EMT-12`): `10 tubos` (`= 30.5 m`), frente **Nivel 2**.
- **Punto 3 (`compras@demo.test`) — Falla:** Se aprobó `REQ-0007` correctamente, pero no existe control en la interfaz para poner precio a la línea de **Nivel 1** en estado `Aprobada` (ver Falla 2).
- **Punto 4 (`gerente@demo.test`) — Falla (bloqueado):** Al abrir **Presupuesto** tras aprobar `REQ-0007` volvió a mostrarse el error de pantalla (Falla 1), por lo que no se pudieron comprobar en pantalla los montos de **Por comprar**, el **Saldo proyectado** ni los avisos de `líneas estimadas` / `líneas sin precio`.
- **Punto 5 (`compras@demo.test` y `gerente@demo.test`) — Falla (parcial):**
  - En Compras (`compras@demo.test`), al abrir **Registrar orden de compra** sobre `REQ-0007` se registró la `OC-2026-0901` con proveedor *Distribuidora Eléctrica Ejemplo (ficticio)*, poniendo precio de **`$100.00` por rollo** a la línea de **Nivel 1** (`2 rollos × $100.00 = $200.00`, visible como *Total de la OC $200.00* en [05b-compras-requisicion-comprada.png](./05b-compras-requisicion-comprada.png)) y dejando **sin precio** la línea de **Nivel 2** (`10 tubos` de `TUB-EMT-12`).
  - La verificación en **Presupuesto** con `gerente@demo.test` quedó bloqueada por la Falla 1.
- **Punto 6 (`bodega@demo.test`) — Pasa:**
  - Desde `REQ-0007 → Registrar entrada de la OC`, se registró la **Entrada #70** (parcial: se quitó `TUB-EMT-12` y se recibió `1 rollo = 100 m` de los `2 rollos` comprados de `CAB-THHN-12N`, documento `CCF CCF-DEMO-9010` con comprobante ficticio). Al revisarla con `gerente@demo.test`, su valor real quedó registrado en **`$100.00`** (`$1.00 por m`), dejando `1 rollo` (`$100.00`) pendiente en `REQ-0007`.
  - En **Nueva salida**, se registró la **Salida #71** de **`50 m`** de `CAB-THHN-12N` para *Instalación circuitos nivel 1*, frente **Nivel 1**. Al revisarla con `gerente@demo.test`, quedó valorizada al costo promedio en **`$28.91`** (`$0.5781 por m`).
- **Puntos 7, 8, 9, 11 y 12 (`gerente@demo.test`) — Falla (bloqueados por Falla 1):**
  - En escritorio (`1280 × 850`) y en móvil (`375 × 812`), `/p/<proyectoId>/presupuesto` muestra *«No se pudo abrir esta pantalla»*. No fue posible verificar en pantalla los montos de **Ejecutado** (esperado `$100.00`), **Comprometido** (esperado `$100.00`), **Consumido** (esperado `$28.91`), **Saldo proyectado**, alerta «Se pasa por $X», totales, comparación con partidas, descarga de Excel ni navegación por teclado (`Tab` / `Enter`).
- **Punto 10 (`residente@demo.test` y `bodega@demo.test`) — Pasa:**
  - En ambos usuarios el menú lateral no muestra el enlace **Presupuesto** (`0` enlaces).
  - Al abrir directamente `/p/<proyectoId>/presupuesto`, ambos ven únicamente el encabezado **Presupuesto** y el aviso *«El presupuesto lo ve quien tiene el permiso «ver costos» en este proyecto.»*, sin la sección «Por nivel o frente», sin montos (`$` ausente) y con `0` errores de consola.
- **Punto 13 (consola del navegador) — Falla:**
  - En los flujos de `residente@demo.test`, `bodega@demo.test` y `compras@demo.test` (fuera de `/presupuesto`) hubo `0` errores de consola y `0` respuestas HTTP ≥ 400.
  - Cada carga de `/presupuesto` con un usuario con «ver costos» (`gerente@demo.test`, `compras@demo.test`, `admin@demo.test`) produce **2 `console.error`** por el `TypeError: Cannot read properties of null (reading 'slice')` en `FormPartida`.
