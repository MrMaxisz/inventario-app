# Etapa 3 · Modelo de datos

Sistema de inventarios por proyecto para la empresa. Base: Supabase (PostgreSQL).
Las migraciones se aplican en orden desde `supabase/migrations/`. Las pruebas están en `pruebas/`.

## Diagrama entidad-relación

Para que se lea mejor, no se dibujan las columnas que apuntan a `perfiles` como autor (`registrado_por`, `creado_por`, `decidido_por`, etc.).

```mermaid
erDiagram
  perfiles ||--o{ proyecto_miembros : "tiene rol en"
  perfiles ||--o{ sugerencias : "envía"
  proyectos ||--o{ proyecto_miembros : "equipo"
  proyectos ||--o| presupuestos : "presupuesto"
  perfiles |o--o{ proyectos : "encargado de bodega"

  unidades ||--o{ materiales : "unidad base"
  materiales ||--o{ material_unidades : "unidades alternas"
  materiales ||--o{ material_proveedores : "SKU y precio de lista"
  proveedores ||--o{ material_proveedores : ""

  proyectos ||--o{ requisiciones : ""
  requisiciones ||--|{ requisicion_lineas : ""
  proyectos ||--o{ frentes : ""
  proyectos ||--o{ frente_montos : "presupuesto por frente"
  frentes ||--o| frente_montos : "monto de materiales"
  frentes |o--o{ requisicion_lineas : "destino del pedido"
  frentes |o--o{ movimientos : "destino en obra"
  requisicion_lineas ||--o| requisicion_precios : "precio negociado"
  requisiciones ||--o{ cotizaciones : "recibe ofertas"
  proveedores ||--o{ cotizaciones : "envían ofertas"
  cotizaciones ||--o{ cotizacion_lineas : "precios ofrecidos"
  requisicion_lineas ||--o{ cotizacion_lineas : "unidad solicitada"
  proveedores |o--o{ requisiciones : "orden de compra"

  proyectos ||--o{ compras_urgentes : ""
  compras_urgentes ||--|{ compra_urgente_lineas : ""

  proyectos ||--o{ movimientos : "kardex"
  movimientos ||--|{ movimiento_lineas : ""
  movimiento_lineas ||--|| movimiento_lineas_costo : "costo"
  movimiento_lineas ||--o| valorizaciones : "costo real posterior"
  movimientos |o--o| movimientos : "revierte a"
  movimientos ||--o| revisiones_entrada : "revisión"
  movimientos ||--o{ entrada_diferencias : "diferencias de recepción"
  requisicion_lineas |o--o{ entrada_diferencias : "línea de la OC"
  materiales ||--o{ entrada_diferencias : "material recibido"
  requisiciones ||--o{ recolecciones : "retiros parciales"
  requisiciones |o--o{ movimientos : "se recibe en"
  compras_urgentes |o--o| movimientos : "genera"
  requisicion_lineas |o--o{ movimiento_lineas : "recibida en"

  proyectos ||--o{ saldos : ""
  materiales ||--o{ saldos : ""
  saldos ||--|| saldos_costo : "valor"

  proyectos |o--o{ herramientas : "ubicación actual"
  herramientas ||--o{ prestamos : ""
  prestamos ||--o| devoluciones : ""
  herramientas ||--o{ herramienta_cambios : "estado y traslados"

  perfiles {
    uuid id PK "= auth.users.id"
    text nombre
    text correo
    bool es_admin
    bool activo
  }
  proyectos {
    uuid id PK
    text codigo UK
    text nombre
    estado_proyecto estado "activo | archivado"
    uuid encargado_bodega_id FK
  }
  proyecto_miembros {
    uuid proyecto_id PK
    uuid usuario_id PK
    rol_proyecto rol
    bool ver_costos
    bool compras_urgentes
    bool ajustes
    bool aprobar_requisiciones
    bool exportar
  }
  presupuestos {
    uuid proyecto_id PK
    numeric monto_usd
  }
  frente_montos {
    uuid frente_id PK,FK
    uuid proyecto_id FK
    numeric materiales_usd
    timestamptz actualizado_en
  }
  unidades {
    text codigo PK "m, u, rollo, caja"
    tipo_unidad tipo
  }
  materiales {
    uuid id PK
    text codigo UK
    text descripcion
    text categoria
    text unidad_base FK
    numeric stock_minimo
  }
  material_unidades {
    uuid material_id PK
    text unidad PK
    numeric factor "1 unidad = factor x base"
  }
  proveedores {
    uuid id PK
    text nombre
    tipo_proveedor tipo
    text nit
  }
  material_proveedores {
    uuid material_id FK
    uuid proveedor_id FK
    text sku
    text descripcion_proveedor
    numeric precio_lista "solo referencia"
  }
  requisiciones {
    uuid id PK
    bigint numero
    estado_requisicion estado
    text numero_oc
    uuid proveedor_id FK
    uuid cotizacion_id FK
  }
  requisicion_lineas {
    uuid id PK
    uuid material_id FK
    numeric cantidad
    text unidad
    numeric cantidad_base
    numeric cantidad_comprada_base
  }
  cotizaciones {
    uuid id PK
    uuid requisicion_id FK
    uuid proyecto_id FK
    uuid proveedor_id FK
    date fecha
    date valida_hasta
    text transporte
    decimal costo_transporte_usd
    boolean elegida
  }
  cotizacion_lineas {
    uuid cotizacion_id PK,FK
    uuid linea_id PK,FK
    uuid proyecto_id FK
    decimal precio_unitario
  }
  requisicion_precios {
    uuid linea_id PK
    numeric precio_unitario_base
  }
  compras_urgentes {
    uuid id PK
    estado_compra_urgente estado
    uuid comprado_por FK
    text motivo
    numeric total_usd
    text comprobante_ruta
  }
  compra_urgente_lineas {
    uuid id PK
    uuid material_id FK
    numeric cantidad
    numeric costo_unitario
  }
  movimientos {
    uuid id PK
    bigint numero
    tipo_movimiento tipo
    timestamptz fecha
    uuid proveedor_id FK
    text documento_numero
    text numero_oc
    uuid persona_usuario_id FK "quien retira"
    text destino "para qué"
    text comprobante_ruta
    bool requiere_revision
    uuid movimiento_revertido_id FK
  }
  movimiento_lineas {
    uuid id PK
    uuid material_id FK
    numeric cantidad
    text unidad
    numeric factor
    numeric delta_base "+ suma, - resta"
  }
  movimiento_lineas_costo {
    uuid linea_id PK
    numeric costo_unitario_base
    numeric valor
    bool costo_estimado
  }
  valorizaciones {
    uuid linea_id UK
    numeric costo_nuevo
    numeric delta_valor
    text aplicado_a "existencia | consumo"
  }
  recolecciones {
    uuid id PK
    uuid requisicion_id FK
    uuid proyecto_id FK
    uuid recogido_por FK
    timestamptz recogido_en
    text notas
    text foto_ruta
  }
  entrada_diferencias {
    uuid id PK
    uuid movimiento_id FK
    uuid proyecto_id FK
    uuid requisicion_linea_id FK
    uuid material_id FK
    text tipo
    numeric cantidad_pedida_base
    numeric cantidad_recibida_base
    text descripcion_hoja
    text nota
    uuid creado_por FK
    timestamptz creado_en
  }
  revisiones_entrada {
    uuid movimiento_id PK
    text comentario
  }
  saldos {
    uuid proyecto_id PK
    uuid material_id PK
    numeric cantidad "CHECK >= 0"
  }
  saldos_costo {
    uuid proyecto_id PK
    uuid material_id PK
    numeric valor
    numeric costo_promedio
  }
  herramientas {
    uuid id PK
    text codigo UK "no se edita"
    text serie
    estado_herramienta estado
    uuid proyecto_id FK "null = bodega de la empresa"
  }
  prestamos {
    uuid id PK
    uuid responsable_usuario_id FK
    timestamptz entregado_en
    date devolver_antes_de
  }
  devoluciones {
    uuid prestamo_id UK
    timestamptz devuelto_en
    condicion_herramienta condicion
  }
  herramienta_cambios {
    uuid herramienta_id FK
    estado_herramienta de_estado
    estado_herramienta a_estado
    text motivo
  }
  bitacora {
    bigint id PK
    uuid usuario_id
    text accion
    text tabla
    jsonb antes
    jsonb despues
    text dispositivo
  }
  sugerencias {
    bigint id PK
    uuid usuario_id FK
    tipo_sugerencia tipo
    text mensaje
    text respuesta
    uuid respondida_por FK
    timestamptz respondida_en
  }
```

## Cómo funciona el stock

- **El stock se calcula a partir de los movimientos.** Cada movimiento (entrada, salida, ajuste...) tiene líneas con `delta_base`: positivo suma y negativo resta, siempre en la unidad base. La tabla `saldos` guarda el total actual para que las consultas sean rápidas, y solo la modifican las funciones.
- **El stock nunca queda negativo**, ni con dos personas despachando al mismo tiempo:
  1. La función bloquea la fila del saldo (`FOR UPDATE`). Si dos salidas del mismo material llegan juntas, la segunda espera a que termine la primera y entonces ve el saldo real.
  2. Si el saldo quedaría negativo, la función cancela toda la operación.
  3. `saldos` tiene `CHECK (cantidad >= 0)` como segunda barrera.
  4. Las líneas se procesan ordenadas por material, para que dos operaciones no se bloqueen entre sí.
- **Nada se edita ni se borra.** Las tablas de movimientos, costos, préstamos y bitácora tienen un trigger que rechaza `UPDATE`, `DELETE` y `TRUNCATE`, incluso al administrador de la base. Un error se corrige con un ajuste o con `revertir_movimiento`, que registra el movimiento inverso con su motivo.

## Cómo funcionan los costos

- **Método: costo promedio ponderado por material y por proyecto.** Una entrada suma cantidad y valor. Una salida se valoriza al promedio de ese momento y guarda ese costo en su línea, para que el reporte no cambie después.
- **De dónde sale el costo de una entrada:**
  1. Si viene de una requisición, toma el precio negociado que Compras registró en la orden de compra.
  2. Si quien registra puede ver costos, puede escribirlo.
  3. Si no hay costo, la línea queda como **costo estimado** (al promedio actual) y Compras registra después el costo real con `valorizar_linea`, sin editar el movimiento.
- **Reporte por proyecto** (`v_costos_proyecto`): recibido, consumido, trasladado, ajustes y existencia, en USD y contra el presupuesto. Se cumple *existencia ≈ recibido − consumido − trasladado + ajustes*; puede haber diferencias de centavos por redondeo cuando un saldo llega a cero.
- **Consumido** = salidas a obra − devoluciones. El sobrante que sale del proyecto al cerrarlo se registra como **traslado** y no cuenta como consumo.
- **Conteo físico** (`conteos`, `conteo_lineas`): cada línea guarda lo contado y el saldo al contar; la diferencia es `contado − saldo al contar`. Al aplicar, las diferencias se registran como un movimiento `ajuste`.
- **Traslados entre obras** (`traslados`, `traslado_lineas`): el envío resta en el origen y la llegada suma en el destino, ambos como movimiento `traslado`, al mismo costo unitario. Por eso *trasladado* es neto (enviado − recibido de otras obras) y la fórmula de existencia se sigue cumpliendo.
- **Costos ocultos:** van en tablas aparte (`*_costo`, `requisicion_precios`, `presupuestos`, `frente_montos`, `valorizaciones`) que solo ve quien tiene el permiso "ver costos". Quien no lo tiene ve las cantidades, pero las vistas de costos le salen vacías.

## Funciones que llama la app

| Función | Quién puede |
|---|---|
| `registrar_entrada` | Bodeguero o residente |
| `registrar_carga_inicial`, `cargar_inventario_inicial` | Bodeguero, residente, gerente o admin |
| `siguiente_codigo_herramienta` | Cualquier usuario con sesión (solo devuelve un código) |
| `resumen_cierre` | Miembros del proyecto o admin (solo cantidades) |
| `solicitar_herramienta`, `cancelar_solicitud_herramienta` | Todos menos solo lectura; cancela solo quien pidió |
| `despachar_solicitud_herramienta`, `rechazar_solicitud_herramienta` | Bodeguero, residente o admin |
| `mi_verificacion` | Cualquier usuario con sesión (solo sobre sí mismo) |
| `estado_frentes` | Equipo del proyecto y administrador. Devuelve cantidades en unidad base. |
| `estado_partidas` | Quien tiene «ver costos» en el proyecto |
| `estado_presupuesto_frentes` | Administrador y equipo con «ver costos», excepto Residente y Bodeguero. Devuelve montos en USD y los conteos de líneas sin precio y estimadas. Para calcular «Por comprar» usa, en orden, el precio registrado, el de la cotización elegida cuando quien consulta puede verla y el costo promedio. |
| `comparativo_cotizaciones` | Compras, administrador y equipo autorizado con «ver costos». Devuelve el total, el transporte, la cobertura y las condiciones de cada oferta, más la elección y su motivo. |
| `guardar_cotizacion` y `elegir_cotizacion` | Compras de un proyecto activo, para requisiciones aprobadas. Guarda encabezado y precios en una transacción y registra la elección con usuario, fecha y motivo si corresponde. |
| `marcar_requisicion_comprada` | Compras. Vincula la OC a la cotización elegida si existe, completa precios faltantes con la oferta y actualiza el precio de referencia por material y proveedor. |
| `asignar_partida` | Admin, gerente o Compras del proyecto |
| `registrar_salida`, `registrar_devolucion`, `registrar_traslado` | Bodeguero o residente |
| `categorias_para_conteo`, `iniciar_conteo`, `agregar_a_conteo`, `contar_material` | Bodeguero o residente de una obra activa. `contar_material` guarda lo contado en unidad base y el saldo de ese momento. |
| `aplicar_conteo`, `cancelar_conteo` | Aplicar: permiso «ajustes» o admin; registra un solo movimiento `ajuste` con las diferencias. Cancelar: bodega o quien hace ajustes. |
| `obras_para_traslado`, `enviar_traslado`, `recibir_traslado`, `cancelar_traslado` | Bodeguero o residente de la obra que envía (enviar, cancelar) o de la que recibe (recibir). El envío y la llegada son movimientos `traslado`; la llegada entra al costo con que salió. |
| `registrar_ajuste`, `revertir_movimiento` | Quien tenga el permiso "ajustes" |
| `por_recoger` | Transporte, Bodega, Residente, Compras, Gerente y Admin. Proyecta líneas pendientes de requisiciones compradas, con datos del proveedor y sin montos. |
| `registrar_recoleccion` | Transporte, Bodega, Residente y Admin. Admite varias visitas para una requisición comprada en un proyecto activo. |
| `descripciones_proveedor_oc` | Bodega, Residente y Admin, para una OC comprada. Devuelve los nombres del proveedor que corresponden a los materiales de la entrada. |
| `material_recibido_reciente` | Residente. Devuelve entradas vigentes de los últimos siete días ligadas a sus requisiciones. |
| `revisar_entrada` | Gerente del proyecto, Compras o Admin. Guarda quién revisó y su comentario. |
| `valorizar_linea` | Compras con permiso "ver costos" |
| `registrar_compra_urgente` | Quien tenga el permiso "compras urgentes" |
| `decidir_compra_urgente` | Bodeguero o residente (confirma) o gerente (aprueba); nunca quien compró |
| `enviar_requisicion` | Autor (residente o supervisor, gerente, bodeguero o admin) |
| `decidir_requisicion` | Solo Compras con permiso "aprobar requisiciones"; ni el admin |
| `marcar_requisicion_comprada` | Compras |
| `prestar_herramienta`, `devolver_herramienta` | Bodeguero o residente |
| `cambiar_herramienta` | Bodega o gerencia del proyecto de origen y de destino |
| `archivar_proyecto` | Gerente o admin, sin existencia, herramientas ni compras pendientes |
| `reabrir_proyecto` | Admin, con motivo |
| `admin_actualizar_usuario` | Admin; no puede desactivarse a sí mismo |
| `admin_marcar_ceo` | Admin; hacer CEO también hace admin; quitar CEO lo deja como admin |
| `admin_listar_usuarios` | Admin; agrega de Auth si la invitación está pendiente y el último ingreso |
| `soy_admin` | Cualquiera; la usa la Edge Function `admin-usuarios` antes de usar la clave de servidor |

Los **encargados de bodega** que muestra la app son los bodegueros y jefes de bodega activos del proyecto; si no hay, el residente (sale de `proyecto_miembros.rol`; regla del 20/12/2026). La columna `proyectos.encargado_bodega_id`, sus validaciones y el trigger `liberar_encargado` siguen en la base, pero la app ya no los usa (cambio del 03/12/2026).

Las consultas exigen un usuario activo y acceso según su rol. El registro de entradas y recolecciones exige un proyecto activo.

## Seguridad (resumen)

- **RLS en todas las tablas.** Quien no está asignado a un proyecto no lo ve ni ve nada de él, fotos incluidas.
- **Usuarios desactivados:** RLS revisa `perfiles.activo` en cada consulta, así que un usuario desactivado deja de ver datos al instante, aunque su sesión siga abierta.
- **2FA del administrador:** si el administrador activó la verificación en dos pasos, sus poderes de administrador solo valen en una sesión verificada (`aal2`).
- **Funciones auxiliares** en el esquema `interno`, que la API no expone. Las piezas que escriben stock no las puede ejecutar ni un usuario autenticado.
- **Escrituras directas limitadas por columna.** Por ejemplo, nadie cambia `estado`, `es_admin` o `saldos` con un `UPDATE`; eso solo pasa por las funciones.
- **Bitácora automática** con usuario, fecha, valores antes y después, y navegador. La ve el admin completa y el gerente la de sus proyectos.
- **Fotos:** bucket privado `comprobantes`, máximo 1 MB por foto, solo imágenes. La ruta es `<proyecto_id>/...`, y solo se sube a proyectos activos propios. No se pueden cambiar ni borrar.

## Pruebas realizadas

`bash pruebas/correr_pruebas.sh` crea un PostgreSQL 17 desechable con Docker, simula lo mínimo de Supabase (`pruebas/00_stub_supabase.sql`), aplica todas las migraciones y corre:

- **203 pruebas de permisos y flujos:** visibilidad por proyecto, costos ocultos, requisición completa, quién crea requisiciones (residente, gerente, bodeguero y admin; compras y lectura no), catálogo (quién crea y edita, unidad base protegida, desactivar con existencia, unidades, SKU), carga inicial desde Excel (materiales nuevos, código sin mayúsculas, unidad alterna, errores con la fila, todo o nada, quién puede), herramientas (ficha, código sugerido, daño, mantenimiento, traslado a la bodega de la empresa, quién ve y quién presta), cierre de proyecto (resumen, bloqueo por existencia y por herramientas, quién archiva y reabre, nota en la bitácora), solicitudes de herramientas (pedir, no repetir, entregar a nombre de quien pidió, rechazar con motivo, cancelar, quién puede), mi cuenta (nombre y teléfono limpios, nadie cambia los datos de otro ni su correo, estado del 2FA), presupuesto por partidas (quién edita y ve montos, suma al presupuesto, comprometido y ejecutado con requisición y entrada parcial, compra urgente sin partida y su asignación, partida única por defecto, no borrar partidas en uso), compra urgente, reversión, costos que cuadran, herramientas, archivar y reabrir, usuario desactivado, 2FA, fotos, usuarios y equipos (solo el admin lista y asigna, encargado de bodega), y preguntas y sugerencias (cada quien ve las suyas, solo el admin responde, nadie borra).
- **17 pruebas de niveles y frentes** y **31 pruebas de presupuesto por frente**.
- **51 pruebas de cotizaciones:** permisos y bitácora, estados, edición atómica, cálculos y cobertura, elección, presupuesto por frente, vínculo de la OC e historial de precios.
- **Pruebas del rango CEO** (`94_pruebas_ceo.sql`): solo el admin nombra CEO; hacer CEO también hace admin; quitar admin quita CEO; no se nombra a alguien desactivado; la base exige que un CEO sea admin.
- **Pruebas del residente suplente** (`95_pruebas_roles_nuevos.sql`): el suplente cuenta como residente solo en su obra (conteos, catálogo, ajustes, encargado de bodega), no como bodeguero ni gerente; si cambia a otro rol deja de ser encargado de bodega; el gerente (Supervisor general en la app) sigue sin hacer conteos; el jefe de bodega cuenta como bodeguero (no como gerente ni residente), aprueba compras urgentes, hace conteos y puede ser encargado de bodega. El supervisor cuenta como residente (hace conteos, puede tener ajustes) y el auxiliar como técnico (sin ajustes, sin conteos, no es encargado de bodega).
- **Pruebas de datos del proyecto** (`96_pruebas_datos_proyecto.sql`): el admin edita nombre, cliente, dirección, fechas y coordenadas (`proyectos.latitud`/`longitud`); la base exige las dos coordenadas juntas y en rango; quien no es admin no cambia nada.
- **Pruebas del conteo físico** (`93_pruebas_conteo.sql`): quién inicia, cuenta, aplica y cancela; un solo conteo en curso; conteo por categorías; unidad alterna; material agregado; salida mientras se cuenta; ajuste con solo las diferencias; no aplicar dos veces ni revertir; no archivar con conteo en curso.
- **Pruebas de traslados entre obras** (`92_pruebas_traslados.sql`): quién envía, recibe y cancela, saldo insuficiente, recepción con faltante y notas, costo en destino, no recibir dos veces, cancelar devuelve el saldo, no archivar con traslados en camino y no revertir envío ni llegada.
- **Dos salidas simultáneas de 200 m sobre 270 m:** la segunda esperó, vio 70 m y fue rechazada.

**Pendiente:** probar contra un proyecto real de Supabase (Auth, Storage y Realtime de verdad) en la etapa 8.

## Decisiones y límites conocidos

- **Herramientas:** el valor de referencia es visible para todo el proyecto (no es costo de material).
- **Compras urgentes:** el detalle con costos lo ven quien compró, bodega, gerencia y Compras (el monto ya aparece en la foto del recibo).
- **Recolección (Fase 4):** `recolecciones` toma el proyecto de la requisición. Cada registro guarda autor, fecha y, opcionalmente, nota y foto en `comprobantes`. La recolección no cambia el pendiente de recibir. Las tablas operativas y las fotos ordinarias están fuera del acceso de Transporte.
- **Diferencias con la OC (Fase 4):** `registrar_entrada` guarda el pendiente al recibir, la cantidad recibida en unidad base y el tipo de cada diferencia. Aplica el faltante o sobrante automáticamente si Bodega no indica un tipo. También guarda lo reportado de forma manual y los materiales fuera de la OC. La diferencia queda ligada al movimiento y, cuando corresponde, a la línea de la requisición. Gerente, Compras o Admin dejan una revisión.
- **Descripción del proveedor:** `material_proveedores.descripcion_proveedor` guarda cómo nombra el material cada proveedor. Para la OC se usa su fila más reciente por fecha de precio. Las consultas de recepción y recolección devuelven el nombre sin incluir el precio.
- **Auditoría y tiempo real:** `recolecciones` y `entrada_diferencias` se auditan, aplican RLS y se publican en Realtime. Los eventos de revisión también se publican para actualizar las pantallas de Compras y Gerencia.
- **Valorizaciones:** si al registrar el costo real todavía hay existencia, la diferencia ajusta su valor; si ya no hay, se suma al consumo. Es una aproximación aceptable para la demo.
- **Sugerencias:** las envía cualquier usuario activo desde «Ayuda» (migración 9); quién y cuándo lo pone la base. Máximo 20 por persona al día para evitar abusos. No se borran, y la recarga de datos de demo las conserva.
- **Catálogo (Fase 2):** se edita en la app (`/catalogo`). La unidad base no cambia si el material ya tiene movimientos, pedidos o saldo; un material no se desactiva con existencia, requisiciones abiertas o compras urgentes pendientes; una presentación de compra no puede ser la unidad base; el código de una unidad no se cambia. Lo exige la base (migración 11), no solo la pantalla.
- **Carga inicial desde Excel (Fase 2):** la app lee la plantilla en el navegador y muestra la vista previa con los errores por fila. Al confirmar llama a `cargar_inventario_inicial`, que en una sola transacción crea los materiales que no están en el catálogo y registra un único movimiento `carga_inicial` (hasta 1000 líneas). Si una fila falla, no queda nada guardado y el mensaje dice la fila del Excel. El costo solo se toma con «ver costos» (migración 12).
- **Herramientas (Fase 2):** la ficha guarda el código en mayúsculas y sin espacios, y no admite dos códigos que solo cambien en mayúsculas (el código identifica la herramienta y no se edita). `siguiente_codigo_herramienta()` sugiere el próximo HER-0000 mirando todas las herramientas. `v_herramienta_cambios` muestra los cambios de estado y traslados con los nombres (migración 13).
- **Cerrar proyecto (Fase 2):** `resumen_cierre(proyecto)` devuelve los números de la lista de verificación (materiales con existencia, herramientas asignadas y prestadas, compras urgentes pendientes, entradas sin revisar, requisiciones abiertas, líneas con costo estimado), contados con las mismas reglas que usa `archivar_proyecto`. Devuelve cantidades para los miembros del proyecto con acceso a la consulta de cierre (migraciones 14 y 22).
- **Solicitudes de herramientas (Fase 2):** quien trabaja en la obra pide una herramienta disponible (`solicitar_herramienta`); el bodeguero o el residente la entrega (`despachar_solicitud_herramienta`, que registra el préstamo a nombre de quien pidió) o la rechaza con motivo; quien pidió puede cancelarla mientras esté pendiente. La tabla `solicitudes_herramienta` no se edita a mano; `v_solicitudes_herramienta` la muestra con nombres. La asignación directa sigue siendo `prestar_herramienta`. Se quitó el QR: no hacía falta para este flujo (migración 15).
- **Mi cuenta (Fase 2):** cada persona cambia su nombre y teléfono (la base los limpia), su contraseña y su verificación en dos pasos. La contraseña y el 2FA los maneja Supabase Auth: la base nunca ve contraseñas ni secretos. Antes de cambiar la contraseña, la app comprueba la actual con un cliente aparte que no toca la sesión abierta. `mi_verificacion()` dice si la persona tiene 2FA activo y si la sesión está verificada (migración 16).
- **Presupuesto por partidas (Fase 3):** `partidas` (nombres, las ve el equipo) y `partida_montos` (materiales, mano de obra e indirectos; solo con «ver costos»). El monto de materiales de una partida es el máximo de compras; pasarlo solo avisa. `estado_partidas(proyecto)` calcula por partida lo ejecutado (valor de entradas y compras urgentes confirmadas, menos reversiones) y lo comprometido (pendiente de requisiciones compradas por su precio, más compras urgentes pendientes), con una fila «Sin partida». Las requisiciones y compras urgentes llevan `partida_id`; las entradas sin requisición se asignan en `movimiento_partida`, porque los movimientos no se editan. `asignar_partida` la cambia (admin, gerente o Compras). Con una sola partida, lo nuevo queda en ella. `presupuestos.monto_usd` es la suma de materiales, para que los reportes de antes sigan igual. Mano de obra e indirectos: por ahora solo el monto presupuestado (migración 17).
- **Respaldos:** semanales y cifrados, con GitHub Actions (`12-respaldos.md`). Incluyen el esquema y todos los datos, también los usuarios de Auth; no incluyen las fotos de Storage.
- **Niveles y frentes (Fase 4):** `frentes` guarda el nombre, tipo, orden y estado por proyecto. `requisicion_lineas.frente_id` y `movimientos.frente_id` son opcionales y solo aceptan el frente del mismo proyecto. Los frentes inactivos conservan su historial. `estado_frentes(proyecto)` suma el pedido de requisiciones aprobadas, compradas o recibidas y calcula las salidas netas de devoluciones y reversiones. El pendiente es pedido menos salido. Las solicitudes y movimientos históricos sin frente conservan la referencia vacía (migración 18).

- **Cotizaciones (Fase 4):** `cotizaciones` guarda una oferta por proveedor y requisición, con referencia, plazos, transporte y notas. Un índice parcial permite una sola elegida. `cotizacion_lineas` guarda el precio en la unidad solicitada, junto con el proyecto para auditoría y Realtime. Las líneas que el proveedor dejó fuera quedan sin fila. `requisiciones.cotizacion_id` se asigna al registrar la OC. El precio definitivo actualiza `material_proveedores` con `sku` nulo, conservando las referencias que sí tienen SKU (migración 20).
- **Presupuesto por nivel o frente (Fase 4):** `frente_montos` guarda una asignación opcional de materiales en USD, junto con quién la actualizó y cuándo. Valida que el frente pertenezca al proyecto, audita cambios y se publica en tiempo real. El monto permanece al desactivar el frente. `estado_presupuesto_frentes(proyecto)` agrupa las entradas y sus reversiones por la línea de requisición, las compras pendientes según el estado de sus líneas y el consumo neto por el frente del movimiento. Las entradas sin línea de requisición y las compras urgentes se incluyen en «Sin frente». El saldo por frente resta al monto asignado lo ejecutado, lo comprometido, lo que falta comprar y los imprevistos abiertos (migraciones 19 y 23).

- **Expediente (Fase 4).** `documentos_proyecto` liga cada ficha al archivo privado en `expediente`. Guarda el nombre original, tipo, período, tamaño, MIME, autor, fecha, notas y, si aplica, el frente. La ruta tiene proyecto, año e identificador. Quitar registra autor, fecha y motivo en la ficha y en la bitácora. El archivo se conserva. El máximo por archivo de la app es 10 MB.
- **Precios pagados (Fase 4).** `precios_pagados(material)` lee el costo unitario base de las entradas vigentes y devuelve hasta 100 líneas recientes. `resumen_precios_pagados(material)` usa todo el historial visible para el último precio y las compras de los últimos 12 meses para el mínimo, máximo y promedio ponderado por cantidad. La cantidad de compras cuenta movimientos distintos. Las consultas incluyen proyectos archivados y aplican «ver costos» por proyecto.
- **Mínimo por proyecto (18/12/2026).** `materiales.stock_minimo` es el mínimo por defecto. `minimos_proyecto` guarda el de cada proyecto y `fijar_minimo_proyecto(proyecto, material, mínimo)` lo cambia; con mínimo nulo vuelve al del catálogo. `v_existencias` usa el del proyecto y, si no hay, el del catálogo, y agrega `minimo_catalogo` y `minimo_propio`. Los indicadores cuentan «bajo mínimo» y «agotados» con la misma regla. Queda en la bitácora (migración 27).
- **Aprobación parcial (18/12/2026).** `decidir_requisicion(requisición, aprobar, motivo, ajustes)` acepta, al aprobar, una lista `[{linea_id, cantidad, motivo}]` con la cantidad aprobada en la unidad de la línea. Solo baja (nunca sube); 0 quita la línea; cada cambio lleva motivo (el de la línea o el general) y debe quedar al menos un material. La línea guarda `cantidad_solicitada` y `motivo_ajuste`; lo quitado pasa a `requisicion_lineas_quitadas`. El trigger de líneas solo permite ese cambio con la requisición enviada, dentro de la función y con el permiso de aprobar. OC, recepción, frentes y partidas usan lo aprobado (migración 28).
- **Imprevistos (Fase 4).** `imprevistos` guarda monto estimado, descripción, fecha, autor, referencias opcionales a frente y partida, y la información del cierre. Solo los abiertos suman a `proyeccion_cierre(proyecto)`. El saldo usa el presupuesto de materiales de las partidas menos el gasto proyectado. Las fichas del expediente y los imprevistos tienen RLS, bitácora y publicación en Realtime.
- **Material completo (Fase 4).** `interno.frente_material_completo(frente)` aísla la regla provisional usando el pendiente por línea de requisición. `frentes_completos(proyecto)` devuelve los frentes activos que cumplen la regla, la fecha de la última entrada vigente del frente y la cantidad de líneas.
