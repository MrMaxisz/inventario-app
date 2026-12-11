# Brief 01 · Codex · Niveles y frentes (Fase 4, bloque 1)

Rama: `fase-4-niveles-frentes` (ya creada, sale de `fase-3-presupuesto-partidas`). No hagas commits.

## Por qué

En la reunión del 7/12/2026 se pidió abastecer y controlar el material por etapa de obra (nivel o frente).
Hoy la salida solo guarda "ubicación en obra" como texto libre (`movimientos.ubicacion_obra`), así que no se puede sumar por nivel.
Este bloque es la base del resto (presupuesto por nivel, alertas, vista del residente).

Lo que aún no está decidido (se valida el sábado) se resuelve aquí con un diseño flexible: el proyecto define sus propios frentes con nombre libre y un tipo.

## Qué construir

### 1. Base de datos — migración nueva `supabase/migrations/20261208000100_frentes.sql`

- Tabla `public.frentes`: `id`, `proyecto_id`, `nombre` (no vacío), `tipo` text con check en (`nivel`, `frente`, `area`, `otro`) default `nivel`, `orden` int default 0, `activo` bool default true, `creado_en`, `creado_por` default `auth.uid()`.
  Índice por proyecto y nombre único por proyecto sin distinguir mayúsculas (igual que `partidas_nombre_unico`).
- `public.requisicion_lineas.frente_id uuid null references public.frentes (id)`: cada línea de una requisición puede ir a un frente distinto (ej. "cable para niveles 1 a 3" = una línea por nivel, o un frente llamado "Niveles 1 a 3").
- `public.movimientos.frente_id uuid null references public.frentes (id)`: una salida va a un frente. Se mantiene `ubicacion_obra` como detalle libre.
- Trigger que rechace un frente de otro proyecto (patrón `interno.partida_del_proyecto`).
- No se borra un frente usado en requisiciones o movimientos: se desactiva (patrón `interno.partida_antes`). Un frente inactivo no se ofrece en los selectores, pero sigue en reportes.
- RLS: leer = miembros del proyecto (`interno.mis_proyectos()`). Crear y editar = admin, gerente y residente del proyecto. Busca los ayudantes de rol que ya existen; si falta uno, créalo en `interno`.
- `public.registrar_salida`: agrega `p_frente uuid default null` y guárdalo. Cuidado con la sobrecarga: elimina la firma vieja antes de crear la nueva y conserva los permisos (`grant execute`) que tenía.
- Donde hoy se guardan las líneas de requisición (insert directo o función), acepta y guarda `frente_id`.
- Función `public.estado_frentes(p_proyecto uuid)` (security definer, valida que el usuario sea miembro) que devuelva por frente y material:
  `frente_id, frente, tipo, orden, activo, material_id, codigo, descripcion, unidad_base, pedido_base, salido_base, pendiente_base`.
  - `pedido_base`: suma de `cantidad_base` de líneas con ese frente en requisiciones Aprobadas, Compradas o Recibidas.
  - `salido_base`: suma neta (salidas menos sus reversiones/devoluciones, como ya se calcula en el kardex) de movimientos de salida con ese frente.
  - `pendiente_base = pedido_base - salido_base`.
  - Sin costos: la ve el residente.
  - Incluye frentes sin movimientos (para listarlos) con material nulo.
- Agrega `frentes` a la publicación de tiempo real como en la migración de partidas.
- Regenera los tipos: `npm run db:tipos`.

### 2. Pruebas SQL

Archivo nuevo `pruebas/20_pruebas_frentes.sql` (o amplía `10_pruebas_flujos.sql` si el script de pruebas solo corre ese; revisa `pruebas/correr_pruebas.sh`). Cubre:
- un frente de otro proyecto se rechaza en una salida y en una línea de requisición;
- un bodeguero no puede crear frentes; un residente sí;
- no se puede borrar un frente usado;
- `estado_frentes` da pedido, salido y pendiente correctos después de una requisición aprobada y una salida parcial.

### 3. Interfaz

- Página nueva "Niveles y frentes" dentro del proyecto (`src/frentes/`), con entrada en el menú lateral de `ProyectoLayout`:
  - lista de frentes en su orden, con tipo y estado; crear, renombrar, cambiar tipo y orden, desactivar/activar (solo quien puede editar);
  - por frente, tabla de materiales con pedido, salido y pendiente (unidad base), y una barra simple de avance de consumo (salido / pedido);
  - estado vacío que explique para qué sirve y cómo crear el primero.
- `NuevaSalida`: selector opcional de frente (solo activos) arriba de "Ubicación en obra".
- `EditarRequisicion`: selector opcional de frente por línea.
- Mostrar el frente en `DetalleMovimiento`, `DetalleRequisicion`, el kardex de `Material.tsx` y el reporte de movimientos (columna nueva, también en la exportación a Excel si el reporte exporta).
- Ayuda (`src/ayuda/contenido.tsx`): sección corta "Niveles y frentes".
- Sigue los componentes y estilos que ya existen (`src/ui/`); nada de librerías nuevas.

### 4. Documentación

Actualiza `docs/03-modelo-de-datos.md`, `docs/04-matriz-de-permisos.md` y `docs/05-flujos.md` con lo nuevo.

## Criterios de aceptación

- `npm run typecheck` y `npm run build` sin errores.
- `npm run db:reset` y `npm run db:pruebas` pasan (las pruebas viejas también).
- Un residente crea "Nivel 1", hace una requisición con una línea para "Nivel 1"; tras aprobarla y registrar una salida parcial a "Nivel 1", la página muestra pedido, salido y pendiente correctos.
- Un bodeguero ve los frentes pero no puede crearlos ni editarlos.

## Entrega

Escribe `docs/evidencia/2026-12-08-niveles-frentes/informe-codex.md` con:
- archivos cambiados y por qué;
- salida resumida de typecheck, build, db:reset y db:pruebas;
- decisiones que tomaste y preguntas abiertas.

Si un comando de base de datos falla por permisos del entorno (Docker), no lo fuerces: anótalo en el informe y sigue con el resto.
