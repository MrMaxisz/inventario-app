# Etapa 4 · Matriz de permisos

Esta matriz describe lo que **ya hace cumplir la base de datos** (RLS y funciones de la Etapa 3), no solo lo que muestra la pantalla. Si alguien se salta la app, la base rechaza lo que no le corresponde.

## Cómo se asignan

- **Administrador:** es una marca global de la persona (`perfiles.es_admin`), no un rol por proyecto. Ve todos los proyectos.
- **CEO** (desde el 18/12/2026): es un administrador con otra etiqueta (`perfiles.es_ceo`, que la base solo permite si también es admin). Puede todo lo del admin en todas las obras, también las nuevas, y la app muestra «CEO» a la par de su nombre. Aparece en el Equipo de cada obra sin agregarlo. Lo asigna un administrador en **Usuarios → (persona) → Hacer CEO**. Quitarle administrador también le quita CEO.
- **Residente, Residente suplente, Supervisor, Jefe de bodega, Auxiliar y Supervisor general** (desde el 19/12/2026):
  - El **Residente** es el encargado de la obra; la app lo muestra así en Inicio, en Mis proyectos y en Equipo. Puede haber más de uno por obra.
  - El **Residente suplente** cubre al Residente: tiene sus mismos permisos en todo (la base lo trata como residente con `interno.rol_equivalente`), pero no aparece como encargado de la obra. En las tablas de abajo, la columna Residente vale también para él.
  - El **Jefe de bodega** manda en la bodega: tiene todo lo del Bodeguero (la base lo trata como bodeguero), además **aprueba** compras urgentes (como el Supervisor general; el bodeguero solo las confirma) y la app le propone «Ajustes y reversiones», con el que aplica los conteos físicos. Aparece primero entre los encargados de bodega. En las tablas de abajo, la columna Bodeguero vale también para él.
  - El **Supervisor** supervisa en campo con los permisos del Residente (la base lo trata como residente), sin ser el encargado de la obra. No confundir con el Supervisor general.
  - El **Auxiliar** tiene los permisos del Técnico (la base lo trata como técnico).
  - El **Supervisor general** es el rol que antes se llamaba Gerente: mismos permisos. En la base sigue siendo `gerente`; solo cambió el nombre que muestra la app, y la app traduce los mensajes de la base que dicen «gerente».
- **Los demás roles se asignan por proyecto:** una persona puede ser Bodeguero en un proyecto y Técnico en otro. En cada proyecto tiene un solo rol, y quien no está asignado a un proyecto no lo ve.
- **Cinco permisos se activan por separado** en cada asignación. Algunos solo se permiten a ciertos roles (lo exige la base):

| Permiso | Roles que pueden tenerlo | Activado al asignar el rol (la app lo propone; el admin lo cambia) |
|---|---|---|
| Ver costos | Todos menos Transporte | Compras, Supervisor general |
| Registrar compras urgentes | Todos menos Solo lectura y Transporte | Supervisor general, Bodeguero, Residente |
| Hacer ajustes y reversiones | Supervisor general, Bodeguero, Residente | Supervisor general, Bodeguero |
| Aprobar requisiciones | Solo Compras | Compras |
| Exportar a Excel | Todos menos Transporte | Compras, Supervisor general |

## Matriz

**Leyenda**
- ✅ puede
- 🔑 solo si tiene ese permiso activado
- — no puede
- ¹ no puede decidir sobre una compra que hizo él mismo
- ² solo en proyectos donde tiene ese rol (las de la bodega de la empresa las ven Supervisor general, Bodeguero y Residente de cualquier proyecto)
- ³ el admin siempre ve costos

En todas las filas el usuario debe estar activo, y para registrar algo el proyecto debe estar activo: un proyecto archivado solo se consulta.

Transporte tiene un menú de proyecto con **Inicio**, **Por recoger** y **Ayuda**. El catálogo común se abre desde **Mis proyectos** en modo de consulta.

### Proyectos y usuarios

Los frentes activos se pueden seleccionar según el permiso de cada flujo. El autor puede elegir un frente por línea de su borrador de requisición. Quien puede registrar salidas y devoluciones puede elegir un frente para el movimiento. Los frentes desactivados siguen disponibles en consultas históricas.

| Acción | Admin | Compras | Supervisor general | Bodeguero | Residente | Técnico | Lectura | Transporte |
|---|---|---|---|---|---|---|---|---|
| Ver el proyecto, su equipo y sus encargados de bodega | ✅ todos | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Crear y editar proyectos | ✅ | — | — | — | — | — | — | — |
| Asignar personas, roles y permisos | ✅ | — | — | — | — | — | — | — |
| Consultar niveles, frentes y su consumo en unidades base | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | — |
| Crear, editar, activar y desactivar frentes del proyecto activo | ✅ | — | ✅ | — | ✅ | — | — | — |
| Fijar el mínimo de existencia de un material en el proyecto activo (o volver al del catálogo) | ✅ | ✅ | ✅ | ✅ | ✅ | — | — | — |
| Ver y descargar documentos del expediente (activo o archivado) | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | — |
| Subir documentos a un proyecto activo | ✅ | ✅ | ✅ | — | ✅ | — | — | — |
| Quitar documentos de un proyecto activo | ✅ | Solo propios | ✅ | Solo propios | Solo propios | Solo propios | Solo propios | — |
| Ver imprevistos y proyección al cierre | ✅ | 🔑 | 🔑 | 🔑 | 🔑 | 🔑 | 🔑 | — |
| Registrar y editar imprevistos abiertos en un proyecto activo | ✅ | — | 🔑 | — | 🔑 | — | — | — |
| Resolver o descartar un imprevisto con nota en un proyecto activo | ✅ | — | 🔑 | — | — | — | — | — |
| Ver presupuesto por partidas (montos, ejecutado, comprometido) | ✅ | 🔑 ver costos | 🔑 | 🔑 | 🔑 | 🔑 | 🔑 | — |
| Definir el presupuesto: partidas con materiales, mano de obra e indirectos | ✅ | — | 🔑 ver costos | — | — | — | — | — |
| Ver presupuesto por nivel o frente | ✅ | 🔑 ver costos | 🔑 ver costos | — | — | 🔑 ver costos | 🔑 ver costos | — |
| Asignar el monto de materiales por nivel o frente en un proyecto activo | ✅ | — | 🔑 ver costos | — | — | — | — | — |
| Ver los nombres de las partidas y elegir la de una requisición | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | — |
| Cambiar la partida de una requisición, compra urgente o entrada | ✅ | ✅ | ✅ | — | — | — | — | — |

El monto de materiales de cada partida es el máximo que Compras puede gastar en ella. Pasarlo **solo avisa**: al registrar la orden de compra y en el presupuesto, donde la partida queda como «Excedida». Si el proyecto tiene una sola partida, todo lo nuevo queda en ella.
| Archivar proyecto | ✅ | — | ✅ | — | — | — | — | — |
| Reabrir proyecto archivado (con motivo) | ✅ | — | — | — | — | — | — | — |

El presupuesto por frente requiere «ver costos». Residente y Bodeguero conservan su consulta de consumo en unidades base en **Niveles y frentes**. Exportar los montos requiere además el permiso «exportar».
| Ver la lista de verificación de cierre | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | — |
| Invitar, desactivar o restablecer contraseña | ✅ | — | — | — | — | — | — | — |
| Editar su propio nombre y teléfono | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Cambiar su contraseña y activar o quitar su verificación en dos pasos | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Quitar la verificación en dos pasos de otra persona (celular perdido) | Panel de Supabase | — | — | — | — | — | — | — |

### Catálogo (común a todos los proyectos)

| Acción | Admin | Compras | Supervisor general | Bodeguero | Residente | Técnico | Lectura | Transporte |
|---|---|---|---|---|---|---|---|---|
| Ver materiales, unidades y proveedores | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Crear material, sus unidades alternas o proveedor | ✅ | ✅ | ✅ | ✅ | ✅ | — | — | — |
| Editar o desactivar material o proveedor | ✅ | ✅ | — | — | — | — | — | — |
| Ver SKU y precios de lista de proveedores | ✅ | ✅ | 🔑 | 🔑 | 🔑 | 🔑 | 🔑 | — |
| Ver precios pagados, incluso de proyectos archivados | ✅ | 🔑 por proyecto | 🔑 | 🔑 | 🔑 | 🔑 | 🔑 | — |
| Editar SKU y precios de lista | ✅ | ✅ | — | — | — | — | — | — |
| Ver y editar la descripción del proveedor en la ficha de material | ✅ | ✅ | — | — | — | — | — | — |
| Administrar la lista de unidades (m, rollo, caja) | ✅ | — | — | — | — | — | — | — |

En "Ver SKU", 🔑 significa: con "ver costos" en al menos un proyecto.

Reglas que aplica la base para todos: la **unidad base** de un material no cambia después de su primer movimiento, pedido o saldo; un material **no se desactiva** si tiene existencia, requisiciones abiertas o compras urgentes pendientes; el **código de una unidad** no se cambia. Desactivar quita el material o proveedor de los formularios sin borrar su historial.

### Inventario y movimientos

| Acción | Admin | Compras | Supervisor general | Bodeguero | Residente | Técnico | Lectura | Transporte |
|---|---|---|---|---|---|---|---|---|
| Ver existencias y kardex (cantidades) | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | — |
| Ver valor, costo promedio y costo de cada movimiento | ✅ | 🔑 ver costos | 🔑 | 🔑 | 🔑 | 🔑 | 🔑 | — |
| Carga inicial desde Excel | ✅ | — | ✅ | ✅ | ✅ | — | — | — |
| Registrar entrada (proveedor, factura u OC, foto) | ✅ | — | — | ✅ | ✅ | — | — | — |
| Escribir el costo en una entrada | ✅ | — | — | 🔑 ver costos | 🔑 ver costos | — | — | — |
| Ver diferencias en el detalle del movimiento | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | — |
| Revisar entrada con diferencias | ✅ | ✅ | ✅ | — | — | — | — | — |
| Registrar el costo real de una entrada estimada | ✅ | 🔑 ver costos | — | — | — | — | — | — |
| Registrar salida, devolución de obra o traslado de sobrante | ✅ | — | — | ✅ | ✅ | — | — | — |
| Ajuste con motivo (conteo, merma) | ✅ | — | 🔑 ajustes | 🔑 ajustes | 🔑 ajustes | — | — | — |
| Revertir un movimiento (con motivo) | ✅ | — | 🔑 ajustes | 🔑 ajustes | 🔑 ajustes | — | — | — |
| Enviar traslado a otra obra; cancelarlo mientras va en camino (obra que envía) | ✅ | — | — | ✅ | ✅ | — | — | — |
| Recibir traslado y confirmar cantidades (obra que recibe) | ✅ | — | — | ✅ | ✅ | — | — | — |
| Iniciar un conteo físico y contar | ✅ | — | — | ✅ | ✅ | — | — | — |
| Aplicar un conteo físico (registra el ajuste) | ✅ | — | 🔑 ajustes | 🔑 ajustes | 🔑 ajustes | — | — | — |
| Cancelar un conteo en curso | ✅ | — | 🔑 ajustes | ✅ | ✅ | — | — | — |
| Ver conteos y sus diferencias | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | — |
| Ver traslados de su obra (que salen o que llegan) | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | — |
| Editar o borrar un movimiento | — | — | — | — | — | — | — | — |
| Subir fotos de facturas y recibos | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | — | — |
| Ver fotos de facturas y recibos | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | — |

"Editar o borrar un movimiento" no lo puede nadie, ni el dueño de la base de datos.

La **carga inicial desde Excel** se hace desde el proyecto (＋ Registrar). Los materiales que la plantilla trae y no están en el catálogo se crean al guardar; quienes pueden cargar también pueden crear materiales.

### Compras urgentes (ferretería)

| Acción | Admin | Compras | Supervisor general | Bodeguero | Residente | Técnico | Lectura | Transporte |
|---|---|---|---|---|---|---|---|---|
| Registrar compra urgente (con foto del recibo) | ✅ | 🔑 compras urg. | 🔑 | 🔑 | 🔑 | 🔑 | — | — |
| Ver la lista y su estado | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | — |
| Ver el detalle con costos | ✅ | ✅ | ✅ | ✅ | ✅ | solo las suyas o 🔑 | 🔑 ver costos | — |
| Confirmar (suma al inventario) | ✅ | — | — | ✅¹ | ✅¹ | — | — | — |
| Aprobar (suma al inventario) | ✅ | — | ✅¹ | — | — | — | — | — |
| Rechazar con motivo | ✅ | — | ✅¹ | ✅¹ | ✅¹ | — | — | — |

### Requisiciones

| Acción | Admin | Compras | Supervisor general | Bodeguero | Residente | Técnico | Lectura | Transporte |
|---|---|---|---|---|---|---|---|---|
| Ver requisiciones y su estado | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | — |
| Crear, editar en borrador y enviar | ✅ (solo las suyas) | — | ✅ (solo las suyas) | ✅ (solo las suyas) | ✅ (solo las suyas) | — | — | — |
| Aprobar o rechazar | — | 🔑 aprobar req. | — | — | — | — | — | — |
| Aprobar con cambios (bajar cantidades o quitar materiales, con motivo) | — | 🔑 aprobar req. | — | — | — | — | — | — |
| Registrar la compra (OC, proveedor, cantidades, precios) | — | ✅ | — | — | — | — | — | — |
| Ver precios negociados de una OC sin cotización | ✅ | 🔑 ver costos | 🔑 | 🔑 | 🔑 | 🔑 | 🔑 | — |
| Ver precios negociados de una OC con cotización | ✅ | 🔑 ver costos | 🔑 ver costos | — | — | — | 🔑 ver costos | — |
| Ver cotizaciones, sus precios y el comparativo | ✅ | ✅ | 🔑 ver costos | — | — | — | 🔑 ver costos | — |
| Agregar, editar, borrar y elegir cotizaciones | — | ✅ | — | — | — | — | — | — |
| Exportar el comparativo de cotizaciones a Excel | ✅ | 🔑 exportar | 🔑 ver costos y exportar | — | — | — | 🔑 ver costos y exportar | — |
| Recibir (se marca sola con la entrada) | ✅ | — | — | ✅ | ✅ | — | — | — |

Compras gestiona las cotizaciones de requisiciones aprobadas en proyectos activos. Para borrar la elegida, primero elige otra. Tras registrar la OC, las cotizaciones quedan de consulta.

### Recolección y recepción

| Acción | Admin | Compras | Supervisor general | Bodeguero | Residente | Técnico | Lectura | Transporte |
|---|---|---|---|---|---|---|---|---|
| Ver «Por recoger» con el nombre que usa el proveedor | ✅ | ✅ | ✅ | ✅ | ✅ | — | — | ✅ |
| Marcar una recolección y adjuntar su hoja de entrega en un proyecto activo | ✅ | — | — | ✅ | ✅ | — | — | ✅ |
| Consultar los registros de recolección y sus fotos del proyecto | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Consultar «Llegó material» para sus propias requisiciones | — | — | — | — | ✅ | — | — | — |

La lista **Por recoger** muestra cantidades por línea. Se actualiza cuando Bodega registra una entrada. Las fotos de Transporte se guardan en la carpeta `<proyecto>/recolecciones/…` del bucket privado de comprobantes.

### Herramientas

| Acción | Admin | Compras | Supervisor general | Bodeguero | Residente | Técnico | Lectura | Transporte |
|---|---|---|---|---|---|---|---|---|
| Ver herramientas, estado e historial | ✅ | ✅² | ✅² | ✅² | ✅² | ✅² | ✅² | — |
| Dar de alta y editar la ficha | ✅ | — | ✅ | ✅ | ✅ | — | — | — |
| Pedir una herramienta desde la app | — | ✅ | ✅ | ✅ | ✅ | ✅ | — | — |
| Entregar o rechazar una solicitud | ✅ | — | — | ✅ | ✅ | — | — | — |
| Asignar (prestar) directamente y recibir devolución | ✅ | — | — | ✅ | ✅ | — | — | — |
| Cambiar estado (mantenimiento, baja) o trasladar | ✅ | — | ✅ | ✅ | ✅ | — | — | — |

Una herramienta prestada no cambia de estado ni se traslada hasta registrar la devolución. Desde la bodega de la empresa, supervisor general, bodeguero y residente solo pueden traerla a su proyecto; el administrador puede todo. El código no se edita. Al entregar una solicitud, el préstamo queda a nombre de quien la pidió; solo quien pidió puede cancelarla mientras esté pendiente. El bodeguero y el residente no necesitan pedir: asignan directamente.

### Reportes y auditoría

| Acción | Admin | Compras | Supervisor general | Bodeguero | Residente | Técnico | Lectura | Transporte |
|---|---|---|---|---|---|---|---|---|
| Existencias, movimientos por fechas y consumo (cantidades) | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | — |
| Costos por proyecto y consumo contra presupuesto | ✅ | 🔑 ver costos | 🔑 | 🔑 | 🔑 | 🔑 | 🔑 | — |
| Indicadores por área: cantidades, tiempos y porcentajes | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | — |
| Indicadores con montos e imprevistos | ✅ | 🔑 ver costos | 🔑 | 🔑 | 🔑 | 🔑 | 🔑 | — |
| Exportar a Excel | ✅ | 🔑 exportar | 🔑 | 🔑 | 🔑 | 🔑 | 🔑 | — |
| Ver bitácora de auditoría | ✅ todo | — | ✅ su proyecto | — | — | — | — | — |

En Indicadores, los de cotizaciones siguen las reglas de la pantalla de cotizaciones (no los ven bodeguero, residente ni técnico) y «Niveles sobre su monto» las del presupuesto por nivel (ver costos, sin bodeguero ni residente). Lo que alguien no puede ver no aparece. Los calcula `indicadores_proyecto()` con los datos que ya registra la app; no hay metas fijas.

### Ayuda, preguntas y sugerencias

| Acción | Admin | Compras | Supervisor general | Bodeguero | Residente | Técnico | Lectura | Transporte |
|---|---|---|---|---|---|---|---|---|
| Ver la guía inicial y las preguntas frecuentes | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Enviar una pregunta, sugerencia o problema (hasta 20 al día) | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Ver sus propios mensajes y la respuesta | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Ver los mensajes de todos y responder | ✅ | — | — | — | — | — | — | — |
| Borrar mensajes | — | — | — | — | — | — | — | — |

## Notas importantes

0. **Datos y ubicación del proyecto** (desde el 19/12/2026): todo el equipo ve código, nombre, cliente, fechas y ubicación, con «Abrir en Google Maps» y «Cómo llegar». Solo el administrador (y el CEO) los edita, en **Datos y ubicación → Editar datos**. La ubicación se pone en un mapa de OpenStreetMap (gratis, sin clave): se busca el lugar por nombre o se toca el punto exacto, y el punto se puede arrastrar. También sirve un enlace de Google Maps (los cortos `maps.app.goo.gl` los lee la función `ubicacion-mapa`), la ubicación del celular o coordenadas escritas. No se usa ninguna API de pago de Google.

1. **Exportar a Excel lo controla la app, no la base.** El archivo se arma en el navegador con datos que la persona ya puede ver. Quitar el permiso evita la descarga, pero no impide que alguien copie lo que tiene en pantalla. La base protege los costos y las cotizaciones con sus permisos de lectura. Compras puede consultar las cotizaciones de su proyecto por su rol.
2. **El supervisor general no registra entradas ni salidas.** Si en un proyecto también hace de bodeguero, se le asigna el rol Bodeguero o Residente en ese proyecto (un rol por proyecto).
3. **El administrador puede pedir material (crear requisiciones), pero no las aprueba** ni registra compras, para cumplir "solo Compras". Puede asignarse el rol Compras en un proyecto si hace falta.
4. **Encargados de bodega:** la app muestra al bodeguero o jefe de bodega y, si no hay, al Residente; a nadie más (desde el 20/12/2026). No se eligen aparte. Es solo lo que se ve: los permisos no cambian, y residentes, suplentes y supervisores siguen registrando entradas, salidas y préstamos. Para cambiar quién es encargado, se cambia su rol en *Equipo*.
5. **Verificación en dos pasos:** si un administrador la activa, sus poderes de administrador solo valen en una sesión verificada.
6. **Quién crea requisiciones:** residente, supervisor general, bodeguero y administrador. Compras no pide (aprueba y compra); técnico y lectura tampoco. Cada requisición la edita y envía solo quien la creó.
