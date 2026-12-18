# Brief 07 · Codex · Transporte, recepción y diferencias (Fase 4, bloque 4)

Rama: `fase-4-recepcion` (ya creada; sale de `fase-4-cotizaciones`). No hagas commits.

## Por qué

En la reunión del 7/12/2026 se pidió:
- mostrar a **Transporte** la descripción completa, el código y la cantidad de cada material que debe recoger;
- que **Bodega** coteje la entrega contra lo pedido e ingrese lo recibido, sabiendo que el proveedor puede usar otra descripción para el mismo material;
- **registrar las diferencias** entre lo pedido y lo recibido (se propuso fotografiar la hoja de entrega como ayuda);
- que el **residente** vea la disponibilidad una vez que Bodega verificó e ingresó el material.

Lo que ya existe y **no** hay que rehacer:
- `registrar_entrada` recibe una requisición `comprada` línea por línea, admite entregas parciales, exige la foto del comprobante y marca `movimientos.requiere_revision` cuando lo recibido no coincide con lo pendiente o llega un material que no estaba en la OC.
- El gerente revisa esas entradas con `revisar_entrada`, que guarda la revisión en `revisiones_entrada`.
- `DetalleRequisicion` ya muestra «recibido X · falta Y» por línea.

Este bloque agrega:
1. el rol Transporte y su lista «Por recoger»;
2. el detalle de cada diferencia;
3. la descripción del proveedor para cada material;
4. el aviso al residente de lo que llegó.

## Entorno (importante)

Si el sandbox de Windows no te deja escribir en las carpetas del repo ni usar npm o Docker, trabaja en una copia y deja **un solo parche** en la raíz del repo, `07-codex-recepcion-transporte.patch`, con tu informe incluido. Claude lo aplica y corre `db:reset`, `db:pruebas`, `db:tipos`, typecheck y build.

Lee `AGENTS.md`. Sigue el patrón de `20261208000300_cotizaciones.sql`:
- funciones `security definer` con `search_path = ''`;
- `interno.exigir`;
- RLS con los ayudantes de `interno`;
- auditoría y tiempo real.

No edites migraciones existentes; usa `create or replace` en las nuevas.

**Pruebas SQL:** `pruebas.usuario()` borra los claims del JWT y el admin de prueba tiene 2FA. Antes de cada verificación como admin, pon `set_config('request.jwt.claims', '{"aal":"aal2"}', false)`. Además, `10_pruebas_flujos.sql` deja desactivado al técnico de prueba.

## Qué construir

### 1. Base de datos

**Migración `supabase/migrations/20261208000400_rol_transporte.sql`.** Contiene solo `alter type public.rol_proyecto add value if not exists 'transporte';`. Va sola porque un valor nuevo de un enum no se puede usar en la misma transacción en que se crea.

**Migración `supabase/migrations/20261208000500_recepcion_transporte.sql`:**

**Rol transporte.** Es miembro del proyecto: ve el proyecto en «Mis proyectos» y el catálogo en solo lectura, como el técnico. No ve costos ni puede tener el permiso «ver costos». Revisa las restricciones que limitan qué permisos acepta cada rol y deja a transporte sin ninguno.
- Lo que sí puede: leer la lista de recolección y marcar recogidas.
- Lo que no puede: registrar entradas ni salidas, pedir material, prestar herramientas.
- Revisa las funciones y políticas que listan roles explícitamente, para que transporte no quede incluido por accidente, por ejemplo en fotos o en tiempo real.

**Descripción del proveedor.** Agrega `material_proveedores.descripcion_proveedor text`: el nombre con que ese proveedor llama al material en su factura o en su hoja de entrega. La edita quien ya edita `material_proveedores` (Compras y el admin).

**Recolección.** Tabla `public.recolecciones`. Columnas:
- `id`;
- `requisicion_id` (references `requisiciones`);
- `proyecto_id` (lo llena un trigger);
- `recogido_por`, default `auth.uid()`;
- `recogido_en`, default `now()`;
- `notas`;
- `foto_ruta`, opcional: foto de la hoja de entrega del proveedor, en el mismo bucket y con la misma regla de ruta (`<proyecto>/...`) que `comprobante_ruta`.

Puede haber varias recolecciones por requisición, porque la entrega puede ser parcial.
- **Función `public.registrar_recoleccion(p_requisicion uuid, p_notas text default null, p_foto_ruta text default null)`:** la usan transporte, bodeguero, residente o el admin, con la requisición `comprada` y el proyecto activo.
- **Leer:** quien es miembro del proyecto, menos el rol lectura si eso simplifica (decide y documenta).

**Función `public.por_recoger(p_proyecto uuid)`.** Una fila por **línea pendiente** de las requisiciones `comprada` del proyecto. La usan transporte, bodeguero, residente, compras, gerente y el admin. Columnas:
- de la requisición: `requisicion_id`, `numero`, `titulo`, `necesaria_para`, `numero_oc`;
- del proveedor: `proveedor` (nombre), `proveedor_telefono`, `proveedor_contacto`;
- `transporte`: el de la cotización elegida si existe (`incluido`, `recoger` o `cobrado`), o nulo;
- del material: `material_codigo`, `material_descripcion` (la descripción completa del catálogo) y `descripcion_proveedor` (de `material_proveedores` para ese material y proveedor; si hay varias filas, la más reciente por `fecha_precio`);
- la cantidad pendiente: `cantidad_pendiente` en la unidad de la línea, `unidad`, `cantidad_pendiente_base` y `unidad_base`;
- de la recolección: `frente`, `ultima_recoleccion_en` y `ultima_recoleccion_por` (nombre).

**Sin ningún precio ni monto.**

**Diferencias por línea.** Tabla `public.entrada_diferencias`. Columnas:
- `id`;
- `movimiento_id` (references `movimientos`);
- `proyecto_id`;
- `requisicion_linea_id` (nulo si llegó un material que no estaba en la OC);
- `material_id`;
- `tipo`: check en (`faltante`, `sobrante`, `danado`, `material_distinto`, `otro`);
- `cantidad_pedida_base`: lo pendiente al momento de recibir;
- `cantidad_recibida_base`;
- `descripcion_hoja`: el texto que traía la hoja del proveedor, opcional;
- `nota`;
- `creado_por`, `creado_en`.

Para registrarlas, reemplaza `registrar_entrada` **con la misma firma**. Cada elemento de `p_lineas` puede traer, opcionales:
- `diferencia_tipo`;
- `descripcion_hoja`;
- `diferencia_nota`.

Reglas:
- Si la cantidad recibida de una línea de OC no coincide con lo pendiente, se crea una fila en `entrada_diferencias`. El tipo es el que mandó Bodega, o `faltante` o `sobrante` según el caso si no mandó ninguno.
- Si Bodega marca `danado` o `material_distinto` en una línea, se crea la fila aunque la cantidad coincida, y la entrada queda con `requiere_revision`.
- Un material que no estaba en la OC crea una fila con `requisicion_linea_id` nulo y tipo `material_distinto`, o el que mandó Bodega.
- Todo lo demás de `registrar_entrada` sigue igual. Las pruebas existentes deben seguir pasando.

Permisos de `entrada_diferencias`:
- **Leer:** quien ve el movimiento.
- **Escribir:** solo por `registrar_entrada`.

**Revisión.** Reemplaza `revisar_entrada` con la misma firma para que también pueda revisar Compras, no solo el gerente y el admin: Compras es quien reclama al proveedor. Ajusta el mensaje de error y el texto de `ROLES` en la app.

Agrega las tablas nuevas a la auditoría y a `supabase_realtime`. `grant execute` de las funciones solo a `authenticated`.

### 2. Pruebas SQL: `pruebas/50_pruebas_recepcion.sql`, agregada a `pruebas/correr_pruebas.sh`

- **Transporte:**
  - no ve costos (ni `v_costos_proyecto`, ni precios, ni cotizaciones);
  - no registra entradas ni salidas;
  - sí lee `por_recoger` y registra una recolección de una requisición comprada;
  - no registra una recolección de una requisición aprobada o recibida, ni en un proyecto archivado.
- No se le puede dar «ver costos» a un miembro con rol transporte.
- **`por_recoger`:**
  - devuelve solo líneas pendientes de requisiciones compradas, con código, descripción, cantidad, unidad y la `descripcion_proveedor` del proveedor de la OC;
  - después de una entrada parcial, devuelve solo lo que falta;
  - no incluye ninguna columna de dinero.
- **Diferencias:**
  - entrada parcial: `faltante` con pedida y recibida correctas;
  - entrada de más: `sobrante`;
  - cantidad exacta pero marcada `danado`: crea la fila y marca revisión;
  - material fuera de la OC: `material_distinto`;
  - la `descripcion_hoja` queda guardada.
- **Revisión:** Compras y el gerente pueden revisar; el bodeguero no.
- Una entrada sin diferencias no crea filas.

### 3. Interfaz

- **Rol Transporte en la app:**
  - en `src/usuarios/permisos.ts`, agrégalo a `ROLES` con «Ve qué hay que recoger y marca la recolección», sin permisos por defecto y sin permisos permitidos;
  - el menú del proyecto, para transporte, muestra solo **Inicio**, **Por recoger** y **Ayuda**.
- **Pantalla «Por recoger»** (`/p/:proyectoId/recoger`). La ven transporte, bodeguero, residente, compras, gerente y el admin.
  - Agrupa por requisición y proveedor: número, título, OC, proveedor con teléfono y contacto (el teléfono como enlace `tel:`), «se necesita para», y un aviso «Hay que recoger» o «Lo entrega el proveedor» según `transporte`.
  - Cada material muestra:
    - el código y la descripción completa, en grande y fácil de leer en el celular;
    - debajo, «El proveedor lo llama: …» si hay `descripcion_proveedor`;
    - la cantidad pendiente con su unidad, bien visible;
    - el frente, si tiene.
  - Botón **«Marcar recogido»** por requisición, con nota y foto de la hoja de entrega opcionales. Reusa el componente de foto que usa la entrada, con compresión. Muestra la última recolección: quién y cuándo.
  - Estado vacío: «No hay nada pendiente de recoger».
  - Está pensada para el celular: tarjetas, letra grande y nada de tablas anchas.
- **Recepción** (el formulario de entrada desde la OC en `src/registrar/NuevaEntrada.tsx`). En cada línea:
  - junto al material, muestra «El proveedor lo llama: …» si existe;
  - cuando la cantidad no coincide con lo pendiente, o si Bodega toca «Hay una diferencia», aparece:
    - el tipo de diferencia (Faltante, Sobrante, Dañado, Material distinto, Otro), que propone faltante o sobrante según la cantidad;
    - un campo opcional «Cómo viene en la hoja del proveedor»;
    - una nota.
  - Antes de guardar, un resumen dice «N líneas con diferencia: se avisará al gerente y a Compras para revisarlas».
- **Detalle del movimiento:** en una entrada con diferencias, una tabla «Diferencias con la orden de compra» con material, tipo, pedido, recibido, cómo venía en la hoja y nota. El botón de revisar existente también aparece para Compras.
- **Catálogo:** en la ficha del material, en la sección de proveedores, se puede escribir y ver la «descripción del proveedor» (solo quien edita proveedores del material).
- **Inicio:**
  - **para el residente**, tarjeta **«Llegó material»**: las entradas de los últimos 7 días ligadas a requisiciones que él creó, con el número de requisición, los materiales y las cantidades recibidas, el frente, y lo que todavía falta. Con un enlace a la requisición.
  - **para transporte**, tarjeta «Por recoger: N requisiciones» con enlace a la pantalla.
- **Ayuda:**
  - un paso a paso «Ver qué recoger y marcarlo» (para transporte, bodega y residente);
  - otro, «Recibir material y anotar diferencias» (para bodega y residente);
  - ajusta el texto de quién revisa las entradas con diferencias.

Nada de esto muestra precios a quien no ve costos.

### 4. Documentación

Actualiza `docs/03-modelo-de-datos.md`, `docs/04-matriz-de-permisos.md` (con una columna Transporte) y `docs/05-flujos.md` (recolección, recepción con diferencias y revisión).

## Datos de ejemplo

Si agregas datos al seed, deben ser ficticios y no nombrar a la empresa cliente. Puedes agregar al seed local un usuario `transporte@demo.test` ficticio, con la misma contraseña de demo del seed (no la escribas en el informe), asignado a DEMO-A como transporte. Agrega también una `descripcion_proveedor` de ejemplo en algún material del seed.

## Criterios de aceptación

- typecheck, build, `db:reset` y `db:pruebas` pasan. Los corre Claude si tu entorno no puede.
- Transporte ve en el celular qué recoger, con el código, la descripción, cómo lo llama el proveedor y la cantidad, y marca la recolección con foto.
- Bodega recibe en parcial y anota un faltante y un dañado. El gerente o Compras ven las diferencias y revisan.
- El residente ve «Llegó material» en su inicio.
- Nadie sin «ver costos» ve montos.

## Entrega

`docs/evidencia/2026-12-08-recepcion/informe-codex.md`, dentro del parche si no puedes escribir. Incluye:
- los archivos cambiados;
- qué corriste y qué no;
- las decisiones que tomaste;
- las preguntas abiertas para el sábado, por ejemplo: ¿qué evento confirma que se completó la descarga de un nivel?, ¿Transporte necesita ver la dirección del proveedor?
