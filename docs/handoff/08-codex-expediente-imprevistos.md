# Brief 08 · Codex · Expediente, precios pagados, imprevistos y aviso de nivel (Fase 4, bloque 5)

Rama: `fase-4-cierre` (ya creada; sale de `fase-4-recepcion`). No hagas commits.

## Por qué

En la reunión del 7/12/2026 se pidió:
- reunir en el **expediente** de cada proyecto las **planillas** y que el residente las cargue y descargue;
- **archivar** proyectos terminados y mantener sus **precios e historial** disponibles para presupuestar proyectos futuros;
- **registrar imprevistos** y mostrar la **proyección de gasto y ahorro al cierre**;
- **avisar cuando se complete la descarga de materiales de un nivel**. Todavía no se decidió qué evento confirma ese cierre (pregunta para el sábado). En este bloque se implementa una definición **provisional** y fácil de cambiar.

Lo que ya existe y **no** hay que rehacer:
- **Archivar y reabrir:** `proyectos.estado` (`activo` | `archivado`), la pantalla `src/proyectos/CerrarProyecto.tsx` con lista de verificación y reporte final, y «Archivados» en Mis proyectos. Un proyecto archivado queda de solo lectura.
- **Presupuesto por frente:** `estado_presupuesto_frentes(p_proyecto)` ya devuelve por frente `asignado_usd`, `ejecutado_usd`, `comprometido_usd`, `por_comprar_usd`, `consumido_usd`, `saldo_proyectado_usd`, `lineas_sin_precio` y `lineas_estimadas`. La versión vigente está en `20261208000300_cotizaciones.sql`.
- **Totales por partida:** `estado_partidas(p_proyecto)` y la pantalla `src/presupuesto/Presupuesto.tsx`, que ya muestra ejecutado, comprometido y disponible de materiales.
- **Costos reales:** `movimiento_lineas_costo.costo_unitario_base` por línea de entrada; `requisicion_precios` y `cotizacion_lineas` para precios negociados. Quien no tiene «ver costos» no los ve (RLS e `interno.puede_ver_costos`).
- **Avance por frente:** `estado_frentes(p_proyecto)` (pedido, salido y pendiente por material).

## Entorno (importante)

Si el sandbox de Windows no te deja escribir en las carpetas del repo ni usar npm o Docker, trabaja en una copia y deja **un solo parche** en la raíz del repo, `08-codex-expediente-imprevistos.patch`, con tu informe incluido. Claude lo aplica y corre `db:reset`, `db:pruebas`, `db:tipos`, typecheck y build.

- **No escribas a mano** `src/lib/database.types.ts`: Claude lo regenera. Si lo necesitas para compilar en tu copia, no lo incluyas en el parche.
- **Delimitadores:** revisa que cada función use `$$ ... $$`. En el bloque anterior el parche perdió un `$` al pasar por PowerShell.

Lee `AGENTS.md`. Sigue el patrón de `20261208000500_recepcion_transporte.sql`:
- funciones `security definer` con `search_path = ''`;
- `interno.exigir`;
- RLS con los ayudantes de `interno` (`mis_proyectos`, `tiene_rol`, `puede_ver_costos`, `es_admin`);
- auditoría (`bitacora`) y tiempo real como en las tablas existentes;
- nada se escribe en un proyecto archivado (reutiliza la verificación que ya usan las demás funciones).

No edites migraciones existentes; usa `create or replace` en las nuevas.

**Pruebas SQL:** `pruebas.usuario()` borra los claims del JWT y el admin de prueba tiene 2FA. Antes de cada verificación como admin, pon `select set_config('request.jwt.claims', '{"aal":"aal2"}', false);`. Además, `10_pruebas_flujos.sql` deja desactivado al técnico de prueba: si lo usas, reactívalo dentro de tu archivo.

**Datos de ejemplo:** todo ficticio y marcado «(ficticio)». No uses el nombre de la empresa cliente; si hace falta, escribe «la empresa».

## Qué construir

Una sola migración: `supabase/migrations/20261209000100_expediente_imprevistos.sql`.

### 1. Expediente: planillas y documentos del proyecto

**Bucket** privado `expediente`. El límite de 10 MB por archivo es una decisión de la app, no del plan. La cuota total de almacenamiento del plan de Supabase **hay que verificarla**: no la escribas como dato en ningún documento.

Tipos permitidos:
- PDF;
- Excel: `xlsx`, `xls` y `csv`;
- Word: `docx`;
- imágenes: `jpg`, `png` y `webp`.

La ruta es `<proyecto_id>/<año>/<uuid>.<ext>`, la misma regla de carpeta por proyecto que `comprobantes`.

**Tabla `public.documentos_proyecto`:**
- `id`;
- `proyecto_id`;
- `tipo`, con check: `planilla`, `plano`, `contrato`, `acta`, `otro`;
- `nombre`, el que escribe el usuario (no vacío);
- `archivo_nombre`, el nombre original;
- `ruta`, única;
- `mime`;
- `tamano_bytes`;
- `frente_id`, opcional y del mismo proyecto;
- `periodo`, opcional (texto corto, p. ej. «Semana 49» o «Noviembre 2026»);
- `notas`;
- `subido_por`, default `auth.uid()`;
- `subido_en`;
- `eliminado_en`, `eliminado_por`: borrado lógico, que oculta el documento sin destruir el archivo.

**Permisos:**
- *Ver y descargar:* todo miembro del proyecto **excepto transporte**, y el admin.
- *Subir:* residente, gerente, compras y admin. Bodega y técnico no suben.
- *Eliminar (lógico):* quien lo subió o el gerente o el admin, y solo con el proyecto activo.
- *Proyecto archivado:* se puede ver y descargar, pero no subir ni eliminar.
- Las políticas de Storage del bucket siguen la misma regla. Revisa que el bucket `comprobantes` no quede afectado.

**Funciones:**
- `registrar_documento(p_proyecto, p_tipo, p_nombre, p_archivo_nombre, p_ruta, p_mime, p_tamano, p_frente, p_periodo, p_notas) returns uuid`:
  - valida que la ruta pertenezca al proyecto y que el objeto exista en `storage.objects`;
  - valida que el frente, si viene, sea del proyecto.
- `eliminar_documento(p_documento, p_motivo)`.

**UI** (`src/expediente/`):
- Nueva pestaña **«Expediente»** en el menú del proyecto (escritorio y «Más» en móvil), visible para quien puede ver documentos.
- Lista agrupada por tipo, con:
  - filtro por tipo y búsqueda por nombre;
  - por fila: nombre, periodo, frente, quién lo subió y cuándo, tamaño, y el botón **Descargar** (URL firmada con el nombre original).
- Formulario «Subir documento», para quien puede subir:
  - archivo, tipo (por defecto «Planilla»), nombre (se propone el del archivo), periodo, frente y notas;
  - muestra el error claro si el archivo pasa de 10 MB o no es de un tipo permitido.
- Botón «Quitar» con confirmación y motivo, para quien puede eliminar.
- En un proyecto archivado: aviso «Proyecto archivado: solo consulta» y sin botones de escritura.
- En Inicio del residente, el gerente y compras: tarjeta pequeña «Últimos documentos» con los 3 más recientes y un enlace al Expediente.

### 2. Precios pagados (historial para presupuestar)

**Función** `public.precios_pagados(p_material uuid)`. Devuelve una fila por cada entrada (no revertida) que tenga costo:
- fecha;
- proyecto (`codigo` y `nombre`, y su estado activo o archivado);
- proveedor;
- cantidad en unidad base;
- `costo_unitario_base`;
- `costo_estimado`;
- número de requisición y de OC si los hay.

Reglas:
- Incluye proyectos **archivados**.
- Solo devuelve filas de proyectos donde el usuario puede ver costos (`interno.puede_ver_costos(proyecto)`); el admin ve todo.
- Orden: más reciente primero; límite razonable (100).

**Función** `public.resumen_precios_pagados(p_material uuid)`, con las mismas reglas. Devuelve:
- último precio, con su fecha y proveedor;
- mínimo, máximo y promedio ponderado por cantidad, de los últimos 12 meses;
- cantidad de compras.

**UI.** En `src/catalogo/FichaMaterial.tsx`, debajo de los precios de lista, agrega la sección **«Precios pagados»** con la llave 🔑, solo si el usuario puede ver costos en al menos un proyecto o es admin:
- arriba, el resumen;
- abajo, la tabla.

Rotula los precios estimados («estimado») y los proyectos archivados («archivado»). En móvil, tarjetas en vez de tabla.

### 3. Imprevistos y proyección al cierre

**Tabla `public.imprevistos`:**
- `id`;
- `proyecto_id`;
- `frente_id`, opcional, del mismo proyecto;
- `partida_id`, opcional, del mismo proyecto;
- `descripcion`, no vacía;
- `monto_estimado_usd`, mayor que 0;
- `estado`, con check: `abierto` (se espera gastar), `resuelto` (ya se reflejó en compras reales) y `descartado`;
- `fecha` (default hoy);
- `registrado_por`, `registrado_en`;
- `cerrado_por`, `cerrado_en`;
- `nota_cierre`.

**Permisos** (los montos son costos):
- *Ver:* quien puede ver costos en el proyecto, y el admin.
- *Registrar y editar:* residente o gerente con ver costos, y el admin.
- *Cerrar* (`resuelto` o `descartado`, con nota obligatoria): gerente con ver costos o admin.
- Nada en proyecto archivado.

**Funciones:**
- `guardar_imprevisto(p_id uuid default null, p_proyecto, p_descripcion, p_monto, p_frente, p_partida, p_fecha) returns uuid` (crea o edita mientras esté `abierto`);
- `cerrar_imprevisto(p_id, p_estado, p_nota)`.

**Proyección al cierre.** Función `public.proyeccion_cierre(p_proyecto)`. Exige ver costos y devuelve una fila con:
- `asignado_usd`: total de materiales de las partidas; usa la misma fuente que la pantalla de Presupuesto;
- `ejecutado_usd`;
- `comprometido_usd`;
- `por_comprar_usd`: material pedido sin comprar que tiene precio;
- `imprevistos_abiertos_usd`;
- `proyectado_usd`, que es ejecutado + comprometido + por comprar + imprevistos abiertos;
- `saldo_proyectado_usd`, que es asignado − proyectado; positivo = ahorro, negativo = sobrecosto;
- `lineas_sin_precio`, para avisar que la proyección es incompleta.

Reutiliza los cálculos existentes de `estado_partidas` y `estado_presupuesto_frentes`; no dupliques reglas.

Además, cambia `estado_presupuesto_frentes` (`create or replace`, misma firma de entrada) para devolver `imprevistos_abiertos_usd` por frente y restarlos de `saldo_proyectado_usd`. Revisa en la UI que nada se rompa por el cambio de columnas.

**UI** (`src/presupuesto/`):
- **Proyección al cierre.** En Presupuesto, arriba de la tabla de partidas:
  - una tarjeta con las cifras de `proyeccion_cierre`;
  - una frase clara: «Al ritmo actual terminarías con **$X de ahorro**» o «… con **$X de sobrecosto**»;
  - el aviso de líneas sin precio si las hay.
- **Imprevistos.** Sección nueva en la misma pantalla:
  - lista con descripción, frente o partida, monto, estado, fecha y autor;
  - formulario para registrar y editar;
  - acciones «Marcar resuelto» y «Descartar» con nota, para quien puede.
- La tabla «Por nivel o frente» muestra la columna de imprevistos.
- En el **reporte final** de Cerrar proyecto, agrega los imprevistos (abiertos, resueltos y descartados, con su total) y el saldo final.

### 4. Aviso «nivel con todo el material recibido» (provisional)

**Definición provisional.** Un frente activo está **completo en material** cuando cumple dos condiciones:
- tiene al menos una línea de requisición comprada;
- ninguna línea de requisición de ese frente en estado aprobada o comprada tiene cantidad pendiente de recibir.

Aísla esta regla en **una sola función**, `interno.frente_material_completo(p_frente uuid) returns boolean`, para cambiarla cuando se decida el evento real.

**Función** `public.frentes_completos(p_proyecto)`, para miembros del proyecto excepto transporte. Devuelve por frente completo:
- `frente_id` y nombre;
- `completo_desde`, la fecha de la última entrada que lo completó;
- total de líneas.

**UI:**
- En Inicio, para residente, gerente, bodega y compras: tarjeta **«Niveles con todo el material recibido»**:
  - lista los que se completaron en los últimos 14 días;
  - cada uno lleva un enlace a Niveles y frentes.
- En `src/frentes/Frentes.tsx`: etiqueta «Material completo» en cada frente que cumpla la regla.
- Texto de ayuda en `src/ayuda/contenido.tsx`, que diga que la regla es provisional.

### 5. Ayuda, permisos y documentación

- `src/usuarios/permisos.ts` y la matriz `docs/04-matriz-de-permisos.md`: Expediente, Imprevistos y Precios pagados por rol.
- `docs/03-modelo-de-datos.md` y `docs/05-flujos.md`: tablas y flujos nuevos.
- `src/ayuda/contenido.tsx`: cómo subir una planilla, qué es un imprevisto, cómo leer la proyección al cierre y qué significa «Material completo».
- `useCambiosEnVivo`: tiempo real para `documentos_proyecto` e `imprevistos`.

### 6. Datos de ejemplo (`supabase/seed/02_datos_demo.sql`)

En DEMO-A:
- **2 documentos.** Una planilla y un plano, ambos «(ficticio)». Inserta objetos de Storage con contenido mínimo o, si no es posible, deja las filas y documenta cómo se ven.
- **3 imprevistos.** Uno abierto, uno resuelto y uno descartado.
- **Un frente completo.** Que la cadena de datos actual deje al menos un frente con todo el material recibido. Si no se puede sin romper otros datos, explícalo.

## Pruebas SQL (`pruebas/60_pruebas_expediente.sql`)

Agrégalo a `pruebas/correr_pruebas.sh` con el título «Expediente, imprevistos y proyección». Como mínimo, verifica esto:

**Expediente**
- Residente sube y registra una planilla. Bodega y técnico no pueden.
- Transporte no ve documentos ni sus archivos en Storage.
- Un miembro de otro proyecto no ve los documentos.
- La ruta de otro proyecto se rechaza.
- Un documento eliminado deja de listarse y queda la auditoría.
- En un proyecto archivado se puede leer pero no subir ni eliminar.

**Precios pagados**
- Solo devuelve proyectos donde el usuario ve costos.
- Incluye proyectos archivados.
- Excluye entradas revertidas.
- El resumen calcula bien el promedio ponderado.

**Imprevistos**
- Residente con ver costos registra; sin ver costos, no.
- Solo gerente o admin cierran, y la nota es obligatoria.
- Bodega no ve montos.

**Proyección**
- `proyeccion_cierre` cuadra: proyectado = suma de componentes y saldo = asignado − proyectado.
- Los imprevistos abiertos restan; los resueltos y descartados no.
- `estado_presupuesto_frentes` resta imprevistos por frente.

**Frente completo**
- Un frente pasa a completo al recibir la última línea pendiente.
- Deja de estar completo si se agrega una requisición nueva y se compra.

## Entrega

1. El parche `08-codex-expediente-imprevistos.patch` en la raíz del repo.
2. El informe `docs/evidencia/2026-12-09-expediente/informe-codex.md`, incluido en el parche, con:
   - qué hiciste;
   - decisiones que tomaste;
   - lo que no pudiste probar;
   - preguntas abiertas.
