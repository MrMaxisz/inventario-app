# Etapa 5 · Flujos

Los flujos siguen las funciones y reglas de la base de datos de la Etapa 3. En cada diagrama:

- Los pasos con doble borde (`[[ ]]`) son la llamada a la función de la base. Ahí se validan permisos y datos, todo en una sola transacción: o se guarda completo o no se guarda nada.
- Al confirmarse un registro, **Realtime** actualiza al instante las pantallas abiertas de las demás personas del proyecto.

## Reglas que aplican a todos los flujos

- **Sin conexión no se registra.** La app muestra «Sin conexión» y desactiva los botones de guardar. Tampoco guarda nada en el teléfono para enviarlo después.
- **Proyecto archivado = solo consulta.** Ningún flujo de registro funciona en un proyecto archivado.
- **Las fotos se suben antes de guardar.** La app comprime la foto en el teléfono (~150 KB), la sube a la carpeta privada del proyecto y después llama a la función con la ruta. Si la función rechaza el registro, la foto queda guardada sin usarse. No se puede borrar desde la app, y es un caso raro que ocupa muy poco.
- **Quién, cuándo y desde qué navegador lo pone la base**, no la persona: `auth.uid()`, `now()` y la bitácora.

---

## 1. Entrada de material

```mermaid
flowchart TD
  A([Llega material a la obra]) --> B[Bodeguero o residente abre «Nueva entrada»]
  B --> C{¿Viene de una requisición<br/>ya comprada?}
  C -- Sí --> D[Elige la requisición:<br/>se cargan OC, proveedor y lo pendiente]
  C -- No --> E[Elige proveedor y escribe<br/>N.º de factura, CCF u OC]
  D --> F[Confirma cantidades y coteja la hoja<br/>con el nombre que usa el proveedor]
  E --> F
  F --> X[Anota las diferencias por línea si las hay] --> G[Toma la foto del comprobante]
  G --> H[[registrar_entrada]]
  H --> I{¿Permiso, proyecto activo,<br/>foto y unidades válidas?}
  I -- No --> I1[Mensaje claro del error<br/>no se guarda nada]
  I -- Sí --> J{¿Hay diferencias con la OC?}
  J -- Sí --> K[Guarda el detalle y marca<br/>«Por revisar»]
  J -- No --> L[Se guarda normal]
  K --> M[Convierte a unidad base<br/>y suma al stock]
  L --> M
  M --> N{¿De dónde sale el costo?}
  N -- Precio de la OC --> P[Costo real]
  N -- Lo escribe quien ve costos --> P
  N -- Nadie lo sabe --> Q[Costo estimado:<br/>Compras registra el real después]
  P --> R{¿Ya no falta nada de la OC?}
  Q --> R
  R -- Sí --> S([Requisición «recibida»])
  R -- No --> T([Requisición sigue «comprada»])
  K -.-> U[Gerencia o Compras revisa<br/>y deja un comentario]
  M -.-> V[El residente ve «Llegó material»<br/>para sus requisiciones]
```

| | |
|---|---|
| **Datos** | Proveedor, tipo y número de documento u OC, foto de la factura y líneas (material, cantidad, unidad y, si ve costos, costo unitario). |
| **Validaciones en la base** | Rol Bodeguero o Residente. Foto en la carpeta del proyecto. Proveedor obligatorio. Unidades configuradas para cada material. Cantidades mayores que 0. |
| **Diferencias** | Al recibir menos o más, se propone Faltante o Sobrante. Bodega puede indicar Daño, Material distinto u Otro, copiar el texto de la hoja y agregar una nota. Si llega un material fuera de la OC, el tipo inicial es Material distinto. |
| **Revisión** | En Movimientos, el gerente, Compras o el administrador abre «Diferencias con la orden de compra» y marca la entrada como revisada con un comentario. |
| **Corrección** | Si se registró mal, quien tiene el permiso de ajustes la revierte con un motivo. Si la entrada era de una OC, la requisición vuelve a «comprada». |

---

## 2. Compra urgente en ferretería

```mermaid
flowchart TD
  A([Falta material crítico en la obra]) --> B[Alguien con el permiso<br/>«compras urgentes» compra en ferretería]
  B --> C[Registra: qué compró, cantidades,<br/>costo de cada cosa, total, para qué<br/>y foto del recibo]
  C --> D[[registrar_compra_urgente]]
  D --> E([Estado: PENDIENTE<br/>todavía no suma al inventario])
  E --> F{¿Quién la revisa?}
  F -- Bodeguero o residente --> G{¿Recibió el material?}
  F -- Gerente --> H{¿La aprueba?}
  G -- Sí --> I[[decidir_compra_urgente: aceptar]]
  H -- Sí --> I
  G -- No --> J[[decidir_compra_urgente: rechazar<br/>con motivo obligatorio]]
  H -- No --> J
  I --> K{¿Quien decide es<br/>quien compró?}
  K -- Sí --> K1[Rechazado:<br/>nadie confirma su propia compra]
  K -- No --> L[CONFIRMADA si fue bodega<br/>APROBADA si fue el gerente]
  L --> M([Suma al stock al costo del recibo<br/>y queda en el kardex])
  J --> N([RECHAZADA: no suma nada])
```

| | |
|---|---|
| **Quién registra** | Cualquier persona del proyecto con el permiso «compras urgentes» (nunca Solo lectura). |
| **Quién decide** | Bodeguero o residente confirman; gerente o admin aprueban. Basta una de las dos. |
| **Control clave** | Quien hizo la compra no puede confirmarla ni aprobarla, aunque tenga el rol (excepto el admin). |
| **Costo** | El de cada línea según el recibo: sube el costo promedio del material si la compra fue más cara (como en el Anexo A de la propuesta). |

---

## 3. Salida de material

```mermaid
flowchart TD
  A([Un técnico pide material en bodega]) --> B[Bodeguero o residente abre «Nueva salida»]
  B --> C[Agrega materiales: la pantalla<br/>muestra lo disponible en tiempo real]
  C --> D[Indica quién retira: un usuario<br/>o el nombre si no tiene cuenta]
  D --> E[Indica para qué y, si aplica,<br/>elige un frente y detalla la ubicación en obra]
  E --> F[[registrar_salida]]
  F --> G[Bloquea el saldo de cada material]
  G --> H{¿Alcanza el stock?}
  H -- No --> I[«Stock insuficiente: hay X m<br/>y se intenta sacar Y m»<br/>no se guarda nada]
  H -- Sí --> J[Resta del stock y valoriza<br/>al costo promedio del momento]
  J --> K([Salida en el kardex y saldo<br/>actualizado en todas las pantallas])
```

**Dos salidas al mismo tiempo:** la segunda espera a que termine la primera y entonces ve el saldo real. Si ya no alcanza, se rechaza. Está probado con dos sesiones simultáneas: 200 m + 200 m sobre 270 m dejan la segunda rechazada y el saldo en 70 m.

**Flujos hermanos** (misma pantalla, otra opción):
- **Devolución de obra:** el material que regresa a bodega suma al stock y descuenta del consumo. Si se elige un frente, el descuento se refleja en su consumo.
- **Traslado:** material que sale del proyecto. Resta, exige motivo y **no** cuenta como consumo. Si va **a otra obra de la app**, la otra obra confirma lo que llegó (ver *Traslados entre obras*); si va a la bodega de la empresa u otro lugar fuera de la app, solo resta aquí.
- **Ajuste:** corrección por conteo o merma. Suma o resta, exige motivo y requiere el permiso de ajustes.

---

## 4. Requisición

```mermaid
stateDiagram-v2
  [*] --> Borrador: residente, gerente, bodeguero o admin la crea
  Borrador --> Borrador: edita líneas (solo su autor)
  Borrador --> [*]: la borra (solo en borrador)
  Borrador --> Enviada: enviar_requisicion
  Enviada --> Aprobada: Compras aprueba
  Enviada --> Rechazada: Compras rechaza con motivo
  Aprobada --> Aprobada: Compras registra, compara y elige cotizaciones
  Aprobada --> Comprada: Compras registra la OC y vincula la cotización elegida si existe
  Comprada --> Comprada: entrada parcial
  Comprada --> Recibida: entrada que completa la OC
  Recibida --> Comprada: se revierte una entrada
  Rechazada --> [*]
  Recibida --> [*]
```

| Paso | Quién | Qué se guarda |
|---|---|---|
| Crear y editar | Residente o supervisor (rol Residente), gerente, bodeguero o administrador; solo su autor la edita | Título, fecha en que se necesita, materiales, cantidades, unidad y frente opcional por línea. |
| Enviar | Su autor | Fecha de envío. Desde aquí ya no se edita. |
| Aprobar o rechazar | **Solo Compras** con el permiso «aprobar requisiciones» (ni el gerente ni el admin). Puede **aprobar con cambios**: bajar la cantidad de una línea o quitarla, nunca subirla, y debe quedar al menos un material | Quién y cuándo. Si rechaza, el motivo. Si aprueba con cambios: lo pedido, lo aprobado y el motivo de cada línea; lo quitado queda aparte. |
| Cotizar y elegir | Compras | Una oferta por proveedor, con precios en la unidad solicitada y sus condiciones. Guarda quién elige, cuándo y el motivo cuando corresponde. |
| Comprar | Compras | Número de OC, proveedor, cantidades y precios definitivos. Vincula la cotización elegida si existe y actualiza el historial de precios por material y proveedor. |
| Recibir | Bodeguero o residente, con una entrada ligada a la requisición | El estado pasa solo a «recibida» cuando no falta nada. |

Una requisición rechazada no se reabre: se crea una nueva. Así queda la historia completa.

### Cotizaciones y comparativo

1. En una requisición aprobada, Compras puede registrar varias ofertas. Marca las líneas que el proveedor dejó fuera y captura el crédito, la entrega, la validez y el transporte.
2. Compara el precio por línea y el total de cada proveedor. El total suma el flete cobrado o el costo estimado de recoger el material cuando aplique. La marca «Más barata» compara solo las ofertas completas.
3. Elige una oferta. Indica por qué si eliges una que no tiene la marca «Más barata». Puedes cambiar la elección mientras siga aprobada.
4. En **Registrar orden de compra** ya aparece el proveedor de la cotización elegida y sus precios. Ajusta las cantidades y precios definitivos. Si vas a comprar a otro proveedor, cambia la elección primero. El flujo también permite comprar sin cotización.

### Recolección y aviso de entrega

1. Compras registra la OC. En **Por recoger**, cada tarjeta muestra proveedor y contacto, datos de la OC, código, descripción y cantidad pendiente de cada material. Si existe una cotización elegida, también indica quién hará el traslado.
2. Transporte, Bodega, el residente o el administrador toca **Marcar recogido**. Puede agregar una nota o una foto de la hoja de entrega. Se registran el nombre y la hora de cada visita. Las entregas parciales pueden tener varias recolecciones.
3. Bodega coteja cada renglón y registra lo recibido. El pendiente cambia con la entrada de inventario. Gerencia y Compras ven las diferencias pendientes de revisión en la app.
4. En **Llegó material**, el residente ve qué recibió Bodega para sus requisiciones en los últimos siete días, cuánto sigue pendiente, el frente de cada línea y un enlace a la requisición.

### Seguimiento por nivel o frente

1. En un proyecto activo, el administrador, el gerente o el residente agrega el frente con nombre, tipo y orden en **Niveles y frentes**.
2. El autor elige un frente activo para cada línea que corresponda. Si pide el mismo material para dos niveles, agrega una línea por nivel.
3. Cuando Compras aprueba la requisición, el material empieza a contar como pedido. Al despachar, bodega elige el frente y puede agregar el local, circuito u otro detalle en **Ubicación en obra**.
4. El equipo consulta pedido, salido neto y pendiente en unidades base. El frente aparece en los detalles, el kardex y el reporte de movimientos, incluida la exportación a Excel. Desactivar un frente lo retira de las nuevas selecciones y conserva su historial.

### Presupuesto de materiales por nivel o frente

1. En **Presupuesto → Por nivel o frente**, el gerente con «ver costos» o el administrador selecciona **Asignado** e ingresa un monto. Las partidas y los frentes son cortes independientes. La pantalla compara los totales de materiales de ambos.
2. Una línea aprobada suma en **Por comprar** con el precio registrado, el de la cotización elegida convertido a la unidad base o el costo promedio actual del material en el proyecto, en ese orden. Solo el costo promedio cuenta como estimado. Al registrarse la orden, el valor pendiente de recibirse pasa a **Comprometido**. Una línea comprada sin precio, o aprobada sin precio registrado, precio de cotización elegida ni costo promedio, incrementa el aviso.
3. Cuando bodega registra una entrada parcial, el valor de lo recibido pasa a **Ejecutado** según el frente de la línea. Revertir la entrada descuenta su valor ejecutado y repone el pendiente de recibir. Las entradas sin línea de requisición y las compras urgentes quedan en **Sin frente**.
4. Las salidas con frente aumentan **Consumido** y las devoluciones con frente lo reducen. Las reversiones compensan el movimiento original. El **Saldo proyectado** resta de lo asignado el ejecutado, el comprometido y lo que falta comprar. Un saldo negativo se muestra como «Se pasa por $X».
5. La tabla conserva lo asignado y el historial de los frentes inactivos. Quien tiene acceso a los montos y permiso «exportar» puede descargarla en Excel.

---

## 5. Préstamo y devolución de herramienta

```mermaid
flowchart TD
  A([Un técnico necesita una herramienta]) --> B{¿La pide en la app?}
  B -- Sí --> S[[solicitar_herramienta<br/>con nota y fecha opcional]]
  S --> S1[Bodega ve «Solicitudes por atender»<br/>y el contador del menú]
  S1 --> S2{¿Entregar?}
  S2 -- Rechazar con motivo --> S3([RECHAZADA<br/>el técnico ve el motivo])
  S2 -- Entregar --> E2[[despachar_solicitud_herramienta]]
  B -- No, la pide en persona --> D[Bodeguero o residente: Asignar a una persona<br/>responsable, fecha opcional, notas]
  D --> E[[prestar_herramienta]]
  E2 --> F([PRESTADA a nombre de quien la pidió<br/>se marca en rojo si vence])
  E --> F
  F --> G[Devolución: bodega abre la ficha<br/>e inspecciona]
  G --> H[[devolver_herramienta]]
  H --> I{¿En qué estado vuelve?}
  I -- Buena --> J([DISPONIBLE])
  I -- Dañada --> K([DAÑADA<br/>descripción obligatoria])
  I -- Extraviada --> L([EXTRAVIADA<br/>descripción obligatoria])
  K --> M[cambiar_herramienta con motivo:<br/>mantenimiento → disponible o baja]
```

| | |
|---|---|
| **Historial** | Cada préstamo guarda a quién se entregó, quién entregó, cuándo, cuándo volvió, quién recibió y en qué estado. Los cambios de estado y los traslados se guardan aparte, con motivo. |
| **Solicitudes** | Las pide cualquiera del proyecto menos «solo lectura» (técnico, gerente, Compras). Solo se pide una herramienta disponible y una sola vez mientras esté pendiente. Quien pidió puede cancelar. Bodega entrega (queda el préstamo a su nombre) o rechaza con motivo. |
| **Traslados** | Una herramienta se mueve entre proyectos o a la bodega de la empresa con `cambiar_herramienta`, nunca mientras está prestada. |

---

## 6. Archivado de proyecto

```mermaid
flowchart TD
  A([La obra termina]) --> B[Gerente abre «Cerrar proyecto»]
  B --> C[La app muestra la lista de verificación]
  C --> D{¿Materiales con existencia?}
  D -- Sí --> D1[Registrar traslado del sobrante<br/>o ajuste por merma o faltante]
  D1 --> C
  D -- No --> E{¿Herramientas asignadas<br/>al proyecto?}
  E -- Sí --> E1[Devolver préstamos y trasladar<br/>a la bodega de la empresa u otro proyecto]
  E1 --> C
  E -- No --> F{¿Compras urgentes pendientes?}
  F -- Sí --> F1[Confirmar o rechazar]
  F1 --> C
  F -- No --> G[Avisos que no bloquean:<br/>entradas sin revisar, requisiciones abiertas,<br/>líneas con costo estimado]
  G --> H[[archivar_proyecto]]
  H --> I([ARCHIVADO: solo lectura])
  I --> J[Se oculta de la lista normal;<br/>se consulta con el filtro «Archivados»]
  J --> K[Reporte final: recibido, consumido,<br/>trasladado, mermas y costo, contra presupuesto]
  I -.-> L[[reabrir_proyecto:<br/>solo el admin, con motivo en bitácora]]
```

| | |
|---|---|
| **Quién** | Gerente del proyecto o admin. Reabre solo el admin. |
| **Bloquea el archivado** | Existencia mayor que 0, herramientas asignadas o compras urgentes pendientes. Lo exige la base, no solo la pantalla. |
| **Reporte del proyecto archivado** | Por material: recibido, consumido (salidas − devoluciones), trasladado, ajustes y su costo, contra el presupuesto. Se exporta a Excel. |
| **Recomendación** | Valorizar las líneas con costo estimado antes de archivar, para que el reporte final use costos reales. Hoy es un aviso que no bloquea; si quieres que bloquee, es un cambio pequeño. |

## Expediente y precios pagados

1. En **Expediente**, residente, gerente, Compras o admin toca **Subir documento**. Elige el archivo, revisa el nombre sugerido, elige el tipo y completa el período, frente o notas si aplican. La app admite PDF, Excel, CSV, DOCX, JPG, PNG y WEBP hasta 10 MB.
2. El equipo con acceso puede filtrar por tipo, buscar por nombre y descargar el original con un enlace firmado. Quien lo subió, el gerente o el admin puede tocar **Quitar** y confirmar con motivo mientras el proyecto esté activo. El sistema conserva el archivo y la auditoría.
3. Con el proyecto archivado puedes consultar el expediente. En **Catálogo → Ficha del material → Precios pagados** siguen disponibles las entradas con costo que puedes consultar en ese proyecto. La sección identifica las estimadas y muestra el promedio por cantidad de los últimos 12 meses.

## Imprevistos y proyección al cierre

1. Si surge un gasto que todavía esperas hacer, abre **Presupuesto → Imprevistos**. Con el rol de residente o gerente y permiso de costos, o como admin, registra el monto estimado y, si aplica, el frente o partida.
2. Si el gasto ya figura en compras, el gerente con costos o el admin lo marca **Resuelto**. Si se canceló, lo marca **Descartado**. En ambos casos escribe la nota.
3. **Proyección al cierre** suma ejecutado, comprometido, por comprar e imprevistos abiertos. El saldo frente al presupuesto de materiales indica ahorro o sobrecosto. Si faltan precios, la app lo indica. El reporte final muestra el saldo y los totales por estado de los imprevistos.

## Aviso de material recibido

Un frente activo muestra **Material completo** si tiene al menos una línea comprada y todas sus líneas aprobadas o compradas quedaron sin pendiente de recibir. La regla es provisional. Una requisición nueva aprobada con pendiente retira el aviso. En Inicio, residente, gerente, bodega y Compras ven los frentes completos cuya última entrada fue en los últimos 14 días.

## Todas las obras (18/12/2026)

Desde **Mis proyectos → Ver todas las obras** (aparece con dos o más obras activas). Una sola pantalla con:

- **¿Dónde hay?**: busca un material y muestra cuánto hay en cada obra, con el aviso de bajo mínimo. Sirve para pedir un traslado antes de comprar.
- **Resumen por obra**: materiales bajo mínimo, requisiciones por aprobar y compras urgentes pendientes; con «ver costos», también en bodega, consumido, presupuesto y % consumido, con total.
- **Indicadores de los últimos 30 días** por obra (tiempo de aprobación, entregas a tiempo, recepciones sin diferencias, herramientas devueltas a tiempo).

No hay permisos nuevos: cada dato sale con las mismas reglas de la base, así que cada persona ve solo sus obras y los montos solo donde tiene «ver costos».

## Traslados entre obras (18/12/2026)

Material que pasa de una obra a otra, con confirmación de quien recibe. Lo hacen bodeguero y residente (y el admin) de cada obra.

```mermaid
flowchart LR
  A[Obra que envía:<br/>＋ Registrar → Traslado → A otra obra] --> B[Sale del inventario<br/>TR-0001 «En camino»]
  B --> C{¿Qué pasa?}
  C -- Llega --> D[Obra que recibe:<br/>Inicio → Recibir<br/>confirma cantidades]
  D --> E[Entra al inventario<br/>al mismo costo]
  C -- Error al enviar --> F[Obra que envía:<br/>Cancelar con motivo]
  F --> G[Vuelve al inventario]
```

1. **Enviar.** En **＋ Registrar → Traslado**, elige **A otra obra**, la obra que recibe, el motivo y los materiales. Al guardar, el material sale del inventario de inmediato (no se puede usar mientras va en camino) y queda el traslado **TR-0001 · En camino**.
2. **Recibir.** La obra que recibe lo ve en **Inicio** («Recibir») y en el menú **Traslados → Por recibir**. Las cantidades vienen llenas con lo enviado. Si llegó menos, se corrige la cantidad y se explica la diferencia (obligatorio). Al confirmar, entra al inventario al **mismo costo unitario** con que salió.
3. **Cancelar.** Solo la obra que envía, solo mientras va en camino y con motivo. El material vuelve a su inventario con una reversión.

Reglas:
- No se envía a la misma obra ni a una obra archivada. Una obra con traslados en camino (de salida o de llegada) **no se puede archivar**.
- Lo que no llegó queda como diferencia anotada en el traslado; no vuelve solo al origen. Si apareció después, la obra que envía lo corrige con un ajuste.
- El envío no se revierte desde Movimientos (se cancela desde Traslados) y la llegada tampoco (se corrige con un ajuste).
- En los costos, **Trasladado** es neto: lo enviado a otras obras o bodegas menos lo recibido de otras obras.
- Sigue existiendo **Fuera de la app** para la bodega de la empresa u otro lugar: solo resta en esta obra.

## Conteo físico guiado (18/12/2026)

Se cuenta la bodega sin ver lo que dice la app y las diferencias se corrigen con un solo ajuste. Está en el menú **Conteo físico** y en **Inventario → Conteo físico**.

```mermaid
flowchart LR
  A[Bodega inicia el conteo<br/>toda la bodega o categorías] --> B[Se cuenta a ciegas<br/>material por material]
  B --> C[Diferencias:<br/>en la app vs. contado]
  C --> D{¿Quién tiene «ajustes»?}
  D -- Aplica con motivo --> E[Un solo ajuste<br/>CF-0001]
  C -- Cancelar con motivo --> F[Sin cambios en el inventario]
```

1. **Iniciar.** El bodeguero o el residente elige **toda la bodega** o **algunas categorías** (útil para contar una parte cada semana). La lista trae los materiales que han pasado por la bodega, también los que hoy están en cero. Solo hay un conteo en curso por obra.
2. **Contar.** Cada material se anota con lo que se ve, sin mostrar lo que dice la app. Se puede contar en una unidad alterna (rollo, caja…); se guarda en la unidad base. Si aparece un material que no estaba en la lista, se agrega. Varias personas pueden contar a la vez: el avance se actualiza al instante.
3. **Diferencias.** Muestra, para cada material contado, lo que decía la app **cuando se anotó** y lo contado. Por eso una salida registrada mientras se cuenta no descuadra el conteo.
4. **Aplicar.** Quien tiene el permiso **ajustes** (o el admin) escribe el motivo y aplica: se registra **un solo ajuste** con todas las diferencias (lo que falta resta; lo que sobra entra al costo promedio). Los materiales sin contar no se tocan. Si no hubo diferencias, el conteo se cierra sin cambiar el inventario.
5. **Cancelar.** Mientras esté en curso, bodega o quien hace ajustes lo cancela con motivo; el inventario queda igual.

Reglas:
- El ajuste de un conteo no se revierte desde Movimientos: si algo quedó mal, se hace otro conteo o un ajuste.
- Si después de contar un material salió más de lo que el conteo resta, al aplicar la app pide volver a contarlo.
- Una obra con un conteo en curso no se puede archivar.
