# Brief 06 · Codex · Cotizaciones y comparativo (Fase 4, bloque 3)

Rama: `fase-4-cotizaciones` (ya creada; sale de `fase-4-admin-proyectos`). No hagas commits.

## Por qué

En la reunión del 7/12/2026 se explicó que Compras compara hoy las ofertas en Excel. Se pidió:
- cargar varias ofertas para una solicitud (se habló de 4 o 5 como ejemplo);
- comparar por línea y por proveedor;
- elegir la oferta considerando también crédito, despacho y transporte, porque comprarle todo a un proveedor puede ahorrar un viaje aunque alguna línea cueste menos en otro lado;
- vincular la orden de compra a la cotización elegida y usar sus precios para actualizar el historial.

Hoy el precio solo se registra al crear la orden de compra (`marcar_requisicion_comprada`), y por eso «Por comprar» del presupuesto por frente se estima con el costo promedio. Con este bloque, el precio queda registrado al elegir la cotización, antes de comprar.

## Entorno (importante)

En las ejecuciones anteriores, el sandbox de Windows no te dejó escribir en las carpetas existentes del repo ni usar npm o Docker. Si vuelve a pasar, no pierdas tiempo: trabaja en una copia y deja **un solo parche** en la raíz del repo, `06-codex-cotizaciones.patch`, que incluya también tu informe. Claude lo aplica y corre `db:reset`, `db:pruebas`, `db:tipos`, typecheck y build.

Lee `AGENTS.md` antes de empezar. Sigue el patrón de `20261208000200_presupuesto_frentes.sql` y de `20261206000100_presupuesto_partidas.sql`:
- funciones `security definer` con `search_path = ''`;
- `interno.exigir`;
- RLS con los ayudantes de `interno`;
- auditoría y tiempo real como en las tablas existentes.

No edites migraciones existentes: si necesitas cambiar una función, usa `create or replace` en la migración nueva.

## Qué construir

### 1. Base de datos: migración nueva `supabase/migrations/20261208000300_cotizaciones.sql`

**Tabla `public.cotizaciones`.** Una oferta de un proveedor para una requisición. Columnas:

| Columna | Definición |
|---|---|
| `id` | pk |
| `requisicion_id` | references `requisiciones`, on delete cascade |
| `proyecto_id` | lo llena un trigger, igual que en `requisicion_lineas` |
| `proveedor_id` | not null |
| `referencia` | text: número o nombre de la oferta del proveedor, opcional |
| `fecha` | date not null, default hoy |
| `valida_hasta` | date |
| `credito_dias` | integer, ≥ 0; 0 = contado |
| `entrega_dias` | integer, ≥ 0 |
| `transporte` | enum o text con check: `incluido` (el proveedor entrega), `recoger` (hay que ir por el material) o `cobrado` (el proveedor entrega y cobra el flete) |
| `costo_transporte_usd` | numeric(14,2), ≥ 0, default 0; solo cuenta si `transporte = 'cobrado'`. Para `recoger`, Compras puede escribir un costo estimado del viaje y también suma |
| `notas` | text |
| `elegida` | boolean, default false |
| `motivo_eleccion` | text |
| `elegida_por` | uuid |
| `elegida_en` | timestamptz |
| `creado_por` | default `auth.uid()` |
| `creado_en` | timestamptz |

Restricciones de la tabla:
- Índice único parcial: una sola elegida por requisición.
- Único (`requisicion_id`, `proveedor_id`): una cotización por proveedor y requisición; si llega otra, se edita.

**Tabla `public.cotizacion_lineas`.** Columnas: `cotizacion_id` (on delete cascade), `linea_id` (references `requisicion_lineas`), `precio_unitario numeric(14,4)` (≥ 0, **en la unidad de la línea de requisición**, no en la base) y `notas`. La pk es (`cotizacion_id`, `linea_id`).
- Si una línea no tiene fila, el proveedor no la cotizó.
- Trigger que valide que la línea es de la misma requisición que la cotización.

**Permisos (RLS):**
- **Leer:** quien ve costos en el proyecto (`interno.puede_ver_costos`), el rol `compras` y el admin.
- **Crear, editar y borrar:** solo el rol `compras` del proyecto, y solo mientras la requisición está `aprobada`, en un proyecto activo. Una cotización elegida no se borra: primero se cambia la elección.
- El residente, el bodeguero y el técnico no ven ni las tablas ni los montos.

**Función `public.elegir_cotizacion(p_cotizacion uuid, p_motivo text default null)`:**
- Solo `compras` y con la requisición `aprobada`.
- Desmarca la elegida anterior de esa requisición, marca esta y guarda el motivo, quién y cuándo.
- Si la cotización elegida **no** es la de menor total entre las que cotizan todas las líneas, el motivo es obligatorio. Mensaje: «Indica por qué eliges una cotización que no es la más barata (crédito, entrega, transporte…)».
- El total de una cotización es la suma de `cantidad * precio_unitario` de sus líneas más el costo de transporte, según la regla de la columna `transporte`.

**Función `public.comparativo_cotizaciones(p_requisicion uuid)`.** Con los mismos permisos de lectura. Devuelve una fila por cotización con:
- `cotizacion_id`, `proveedor`, `referencia`, `fecha`, `valida_hasta`, `vencida` (`valida_hasta < hoy`), `credito_dias`, `entrega_dias`, `transporte`;
- `subtotal_usd`, `transporte_usd`, `total_usd`;
- `lineas_cotizadas`, `lineas_totales`, `completa` (cotiza todas las líneas);
- `mas_barata` (menor total entre las completas), `elegida`, `motivo_eleccion`.

El detalle de precios por línea lo puede leer la interfaz directo de `cotizacion_lineas`.

**Compra vinculada.** Agrega `requisiciones.cotizacion_id` (references `cotizaciones`; la app no puede escribirla directo). Reemplaza `marcar_requisicion_comprada` **con la misma firma**:
- Si la requisición tiene una cotización elegida, el proveedor de la OC debe ser el de esa cotización. Si no coincide: «La orden debe ir al proveedor de la cotización elegida; cambia la elección si compras a otro». Se guarda `requisiciones.cotizacion_id`.
- Si una línea llega sin `precio_unitario` y la cotización elegida la cotizó, se usa ese precio, convertido a la unidad base como ya hace la función.
- Si no hay cotización elegida, todo sigue como hoy (compra sin cotización).
- Al comprar, **actualiza el historial de precios**: para cada línea con precio, inserta o actualiza `material_proveedores` del material y del proveedor de la OC, con sku nulo, `precio_lista` en la unidad de la línea, `unidad` de la línea y `fecha_precio` = hoy. Revisa la restricción única `nulls not distinct` (`material_id`, `proveedor_id`, `sku`) y no dupliques filas.

**Presupuesto.** Reemplaza `estado_presupuesto_frentes` con la misma firma y las mismas columnas. En «Por comprar», el precio de una línea aprobada sale de este orden:
1. `requisicion_precios`;
2. el precio de la cotización elegida, convertido a base (`precio_unitario / factor`);
3. el costo promedio (como hoy).

Una línea con precio de la cotización elegida ya **no** cuenta como estimada. Mantén `lineas_estimadas` y `lineas_sin_precio` con ese criterio.

`grant execute` solo a `authenticated`. Agrega las tablas nuevas a la publicación `supabase_realtime` y a la auditoría.

### 2. Pruebas SQL: `pruebas/40_pruebas_cotizaciones.sql`, agregada a `pruebas/correr_pruebas.sh`

- El residente y el bodeguero no leen cotizaciones ni llaman al comparativo. Compras, el gerente con «ver costos» y el admin sí leen. Solo compras crea, edita y elige.
- No se cotiza una requisición en borrador, enviada, rechazada ni comprada. Una línea de otra requisición se rechaza. No se repite el proveedor en la misma requisición.
- Comparativo con números. Requisición aprobada con 2 líneas y 3 cotizaciones:
  - A completa y más barata, con transporte `recoger` y costo estimado;
  - B completa, más cara, con crédito de 30 días y transporte incluido;
  - C solo cotiza una línea.

  Hay que comprobar los totales, `completa`, `mas_barata` y que la única «más barata» es una completa.
- Elegir B sin motivo falla; con motivo funciona. Elegir otra desmarca la anterior y nunca hay dos elegidas.
- `estado_presupuesto_frentes`: con B elegida, «Por comprar» usa los precios de B y la línea no cuenta como estimada.
- `marcar_requisicion_comprada`:
  - con otro proveedor falla;
  - con el de B y líneas sin precio, usa los precios de B, guarda `cotizacion_id` y actualiza `material_proveedores`: `precio_lista` y `fecha_precio` nuevos, sin duplicar si ya existía la fila;
  - después de comprar, la cotización ya no se puede editar ni borrar.
- La compra sin cotización sigue funcionando como antes. Las pruebas existentes siguen pasando.

### 3. Interfaz

En el detalle de la requisición (`src/requisiciones/DetalleRequisicion.tsx`), sección nueva **«Cotizaciones»**:
- La ven compras, quien ve costos y el admin. Aparece desde que la requisición está `aprobada`; en `comprada` o `recibida` queda de solo lectura.
- **Botón «Agregar cotización»** (solo compras, con la requisición aprobada). Abre un formulario con:
  - proveedor (selector del catálogo; usa el componente de proveedores que ya exista);
  - referencia, fecha y válida hasta;
  - crédito en días (0 = contado) y entrega en días;
  - transporte (Incluido / Hay que recoger / Cobrado aparte) y su costo cuando aplica;
  - notas;
  - una fila por línea de la requisición (material, cantidad y unidad) con el precio unitario en esa unidad y la opción «No lo cotizó».

  La cotización se puede editar mientras la requisición siga aprobada.
- **Comparativo**: una tabla con una fila por línea y una columna por proveedor.
  - Cada celda muestra el precio unitario y el subtotal; el menor precio de cada línea se resalta y «No cotizó» va en gris.
  - El pie de cada columna muestra subtotal, transporte, **total**, «cotiza N de M líneas», crédito, entrega y validez (con «Vencida» en alerta si aplica).
  - La columna más barata entre las completas lleva la marca «Más barata». La elegida lleva «Elegida» y el motivo.
  - En el celular, la tabla debe desplazarse dentro de su contenedor sin romper la página. Si queda mejor, usa tarjetas por proveedor con el total arriba.
- **Botón «Elegir»** por cotización (solo compras). Si no es la más barata, pide el motivo antes de confirmar. Muestra los errores de la base tal cual, con `mensajeDeError`.
- **Exportar el comparativo a Excel** con el mismo mecanismo que usan las otras exportaciones.
- **Registrar orden de compra**: si hay una cotización elegida, el formulario actual llega con el proveedor ya puesto y los precios de cada línea tomados de la cotización (editables), más un aviso: «Precios de la cotización elegida de <proveedor>». Si no hay cotización, el formulario sigue igual que hoy.
- **Ayuda**: agrega un paso a paso «Cotizar y comparar una requisición» (para compras) en `src/ayuda/contenido.tsx`, y ajusta el texto de «Por comprar» del presupuesto para que diga que primero usa el precio de la cotización elegida.

### 4. Documentación

Actualiza `docs/03-modelo-de-datos.md` (tablas, funciones y conteo de pruebas), `docs/04-matriz-de-permisos.md` (filas de cotizaciones) y `docs/05-flujos.md` (flujo de requisición con cotizaciones).

## Datos de ejemplo

Si agregas datos al seed, deben ser claramente ficticios (proveedores «… (ficticio)») y no nombrar a la empresa cliente. No es obligatorio agregar datos al seed.

## Criterios de aceptación

- typecheck, build, `db:reset` y `db:pruebas` pasan. Los corre Claude si tu entorno no puede.
- Con compras: tres cotizaciones para una requisición aprobada, comparativo con los totales correctos, elección con motivo, y una OC que llega con proveedor y precios de la elegida.
- El residente y el bodeguero no ven la sección ni ningún precio.

## Entrega

`docs/evidencia/2026-12-08-cotizaciones/informe-codex.md` (dentro del parche si no puedes escribir). Incluye:
- los archivos cambiados y por qué;
- qué pudiste correr y qué no;
- las decisiones que tomaste;
- las preguntas abiertas para la validación del sábado, por ejemplo: ¿la elección la autoriza alguien más que Compras?, ¿se adjunta el PDF o la foto de la oferta?
