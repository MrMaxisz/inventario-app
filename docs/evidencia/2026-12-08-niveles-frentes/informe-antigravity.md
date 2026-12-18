# Informe Antigravity · Verificar niveles y frentes

8 de diciembre de 2026 · Rama `fase-4-niveles-frentes`

Verificación en navegador (Chromium sobre `http://localhost:5173`) contra Supabase local reiniciado con `npm run db:reset` y los usuarios `@demo.test` del seed local. Proyecto probado: **Edificio de oficinas · Proyecto Demo A** (`DEMO-A`). No se modificó código ni se hicieron commits ni publicaciones.

## Resumen por punto

| # | Verificación | Resultado | Evidencia |
|---|---|---|---|
| 1 | Residente: entrada a proyecto activo → «Niveles y frentes» y estado vacío | **Pasa** | [01-residente-estado-vacio.png](./01-residente-estado-vacio.png) |
| 2 | Residente: crear «Nivel 1» (tipo nivel) y «Nivel 2», cambiar orden, desactivar y reactivar «Nivel 2» | **Pasa** | [02a-residente-orden-cambiado.png](./02a-residente-orden-cambiado.png), [02b-residente-nivel2-desactivado.png](./02b-residente-nivel2-desactivado.png) |
| 3 | Residente: crear requisición con dos líneas (una para «Nivel 1» y otra sin frente) y enviarla | **Pasa** | [03a-residente-requisicion-borrador.png](./03a-residente-requisicion-borrador.png), [03b-residente-requisicion-enviada.png](./03b-residente-requisicion-enviada.png) |
| 3b | Aprobación de requisición (quien aprueba según permisos del seed: `compras@demo.test`) | **Pasa** | [04-compras-requisicion-aprobada.png](./04-compras-requisicion-aprobada.png) |
| 4 | Bodeguero: ve «Niveles y frentes» pero no puede crear ni editar | **Pasa** | [05-bodeguero-solo-lectura.png](./05-bodeguero-solo-lectura.png) |
| 5 | Bodeguero: registra entrada del material y luego salida parcial con frente «Nivel 1» | **Pasa** | [06-bodeguero-salida-registrada.png](./06-bodeguero-salida-registrada.png) |
| 6 | Residente: en «Niveles y frentes» → «Nivel 1» cuadran pedido, salido, pendiente y barra de avance | **Pasa** | [07-residente-avance-nivel-1.png](./07-residente-avance-nivel-1.png) |
| 7 | Frente visible en detalle de salida, detalle de requisición, kardex, reporte de movimientos y Excel | **Pasa** | [08a-detalle-salida-frente.png](./08a-detalle-salida-frente.png), [08b-detalle-requisicion-frente.png](./08b-detalle-requisicion-frente.png), [08c-kardex-material-frente.png](./08c-kardex-material-frente.png), [08d-reporte-movimientos-frente.png](./08d-reporte-movimientos-frente.png) |
| 8 | Un frente desactivado no aparece en el selector de la salida | **Pasa** | [09-selector-salida-sin-inactivo.png](./09-selector-salida-sin-inactivo.png) |
| 9 | Vista móvil (375 px) de «Niveles y frentes» y del selector en la salida sin cortes ni elementos encimados | **Pasa** | [10a-movil-375-frentes.png](./10a-movil-375-frentes.png), [10a2-movil-375-frentes-consumo.png](./10a2-movil-375-frentes-consumo.png), [10b-movil-375-frentes-formulario.png](./10b-movil-375-frentes-formulario.png), [10c-movil-375-salida-selector.png](./10c-movil-375-salida-selector.png) |
| 10 | Teclado (`Tab` / `Enter` / flechas): crear frente y elegirlo en la salida | **Pasa** | [11-teclado-frente-elegido.png](./11-teclado-frente-elegido.png) |
| 11 | Consola del navegador sin errores durante todo el recorrido | **Pasa** | 0 `console.error`, 0 `pageerror`, 0 respuestas HTTP ≥ 400 |

## Detalle de cada comprobación

1. **Estado vacío (residente, `residente@demo.test`) — Pasa.**
   - En `DEMO-A`, la opción **Niveles y frentes** aparece en el menú lateral y abre `/p/<id>/frentes`.
   - Muestra el estado vacío «Todavía no hay frentes» con indicación para crear el primero y el botón **Agregar frente**.

2. **Alta, orden, desactivación y reactivación (residente) — Pasa.**
   - Se crearon **Nivel 1** (tipo `Nivel`, orden `10`) y **Nivel 2** (tipo `Nivel`, orden `20`).
   - Al editar **Nivel 2** y cambiar su orden a `5`, subió de inmediato encima de **Nivel 1** (`['Nivel 2', 'Nivel 1']`); al devolverlo a `20`, regresó debajo.
   - Al pulsar **Desactivar** en **Nivel 2**, pasó a la etiqueta `Inactivo` y el botón cambió a **Activar**; al volver a activarlo, recuperó `Activo`.

3. **Requisición con y sin frente (residente) — Pasa.**
   - Se creó la requisición `REQ-0007` (*Material eléctrico verificación frentes*) con dos líneas:
     - `Cable THHN #12 AWG negro (ficticio)` (`CAB-THHN-12N`): `1 rollo` (`= 100 m`), frente **Nivel 1**.
     - `Tubería EMT 1/2" (ficticio)` (`TUB-EMT-12`): `10 tubos` (`= 30.5 m`), **Sin frente**.
   - Se envió a Compras. En el detalle se mostró `Frente: Nivel 1` únicamente en la primera línea.

3b. **Aprobación de la requisición — Pasa (nota de rol).**
   - Con `gerente@demo.test` se confirmó que en «Qué sigue» aparece *«Esperando que Compras la apruebe o la rechace»* y no tiene botón de aprobar (coherente con el permiso `aprobar_requisiciones = false` en el seed).
   - Con `compras@demo.test` (`aprobar_requisiciones = true`) se aprobó `REQ-0007`, pasando a estado `Aprobada`.

4. **Solo lectura para bodeguero (`bodega@demo.test`) — Pasa.**
   - El bodeguero accede a **Niveles y frentes** y consulta los frentes y el pedido ya aprobado de **Nivel 1** (`100 m`).
   - No se muestran los botones **Agregar frente**, **Editar**, **Desactivar** ni **Activar** (0 botones de edición).

5. **Entrada y salida parcial (bodeguero) — Pasa.**
   - Se registró la entrada `#70` de `1 rollo` (`100 m`) de `CAB-THHN-12N` con comprobante y documento `CCF FAC-DEMO-9001`.
   - Se registró la salida `#71` de `40 m` de `CAB-THHN-12N` con destino *Instalación circuitos nivel 1*, retiró `Residente Demo` y frente **Nivel 1**.

6. **Cálculo y barra de avance en «Nivel 1» (residente) — Pasa.**
   - En **Niveles y frentes → Nivel 1** aparece únicamente `Cable THHN #12 AWG negro (ficticio)` (la línea sin frente de `REQ-0007` no se mezcla en ningún frente):
     - **Pedido:** `100 m`
     - **Salido:** `40 m`
     - **Pendiente:** `60 m`
     - **Consumo:** barra `<progress value="40" max="100">` con texto `40 %`.
   - **Nivel 2** mantiene el mensaje *«Todavía no hay materiales pedidos ni despachados para este frente»*.

7. **Presencia del frente en vistas y exportación — Pasa.**
   - **Detalle de la salida (`#71`):** muestra el campo `Nivel o frente: Nivel 1`.
   - **Detalle de la requisición (`REQ-0007`):** muestra `Frente: Nivel 1` en la línea de `CAB-THHN-12N` y nada en la línea de `TUB-EMT-12`.
   - **Kardex del material (`CAB-THHN-12N`):** incluye la columna `Frente` con `Nivel 1` en la fila de `Salida #71` y `—` en los movimientos sin frente.
   - **Reporte de movimientos (en pantalla):** incluye la columna `Frente` con `Nivel 1` en la fila de `Salida #71` (`-40 m`, *Instalación circuitos nivel 1*).
   - **Excel del reporte:** `residente@demo.test` no tiene permiso `exportar` (comportamiento esperado según el seed y el aviso de pantalla). Con `gerente@demo.test` (`exportar = true`) se descargó `movimientos-DEMO-A-2026-11-08-a-2026-12-08.xlsx` y se verificó su contenido: la hoja `Movimientos` tiene la columna `Frente` (columna 12, índice 11) con el valor `Nivel 1` en la fila de la salida `#71`.

8. **Frente desactivado fuera del selector de salida (residente) — Pasa.**
   - Tras desactivar **Nivel 2**, al abrir **Nueva salida** el selector `Nivel o frente (opcional)` solo listó `['Sin frente', 'Nivel 1']`; **Nivel 2** no aparece.

9. **Vista móvil a 375 px — Pasa.**
   - En `375 × 812 px`, tanto **Niveles y frentes** (lista y formulario abierto) como **Nueva salida** (selector `Nivel o frente (opcional)` con caja `x=33, width=309`) mantienen `documentElement.scrollWidth === 375` (cero desbordamiento horizontal de página), sin textos cortados ni controles encimados y con la barra inferior fija en su lugar.
   - La tabla de materiales dentro de la tarjeta de **Nivel 1** usa desplazamiento horizontal interno (`overflow-x-auto`, `clientWidth=341`, `scrollWidth=459`), permitiendo llegar sin cortes a la columna **Consumo** (`40 %`).

10. **Navegación solo con teclado — Pasa.**
    - En **Niveles y frentes**, avanzando con `Tab` se alcanzó el botón **Agregar frente** y con `Enter` se abrió el formulario (el campo **Nombre** recibió foco automático). Se escribió `Frente Teclado`, con `Tab` y `ArrowDown` se eligió tipo `Frente`, con `Tab` se puso orden `30`, y con `Tab` + `Enter` en **Guardar frente** se creó el registro.
    - En **Nueva salida**, avanzando con `Tab` se llegó al selector `Nivel o frente (opcional)` y con `ArrowDown` se eligió `Frente Teclado`.

11. **Consola del navegador — Pasa.**
    - Durante todo el recorrido multiusuario y de vistas (escritorio y 375 px) se registraron `0` errores en `console.error`, `0` excepciones no capturadas (`pageerror`) y `0` respuestas HTTP de error (`>= 400`).

## Observaciones menores (no bloqueantes)

No se detectaron fallas funcionales, pero al revisar las capturas surgieron dos detalles visuales menores para valoración de Claude:

1. **Envoltura del porcentaje en móvil (375 px):** en [10a2-movil-375-frentes-consumo.png](./10a2-movil-375-frentes-consumo.png), al desplazar horizontalmente la tabla de `Nivel 1` hasta la columna **Consumo**, el texto `40 %` se parte en dos líneas (`40` arriba y `%` abajo) porque el `<span>` del porcentaje en `AvanceConsumo` no lleva `whitespace-nowrap`.
2. **Ancho de la tabla del Kardex en escritorio (1280 px):** en [08c-kardex-material-frente.png](./08c-kardex-material-frente.png), al agregar la columna **Frente** a la tabla del kardex, la última columna (**Saldo**) rebasa levemente el contenedor izquierdo y queda parcialmente oculta hasta hacer desplazamiento horizontal dentro del recuadro de la tabla.
