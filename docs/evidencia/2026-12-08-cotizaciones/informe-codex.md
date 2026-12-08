# Informe de Codex · Cotizaciones y comparativo

Rama `fase-4-cotizaciones` · Brief 06 · 8 de diciembre de 2026

## Archivos

| Archivo | Cambio |
|---|---|
| `supabase/migrations/20261208000300_cotizaciones.sql` | Crea las ofertas y sus precios, aplica los permisos, registra la elección y habilita auditoría y Realtime. Vincula la OC, actualiza el precio de referencia y ajusta «Por comprar». |
| `pruebas/40_pruebas_cotizaciones.sql`, `pruebas/correr_pruebas.sh` | Agrega 51 verificaciones de permisos, estados, edición atómica, comparativo, elección, presupuesto y registro de compra. |
| `src/requisiciones/Cotizaciones.tsx`, `src/requisiciones/FormularioCotizacion.tsx`, `src/requisiciones/useCotizaciones.ts` | Agrega el formulario, la tabla desplazable, las acciones de Compras y la exportación a Excel. Consulta el detalle de precios con RLS y actualiza el comparativo con los eventos del proyecto. |
| `src/requisiciones/DetalleRequisicion.tsx`, `src/registrar/SelectorProveedor.tsx` | Integra la sección de Cotizaciones y precarga el proveedor y los precios en la OC. El selector muestra el proveedor ya vinculado aunque esté inactivo en el catálogo y puede usarse dos veces en la pantalla. |
| `src/lib/database.types.ts`, `src/lib/errores.ts`, `src/lib/useCambiosEnVivo.ts` | Incorpora los tipos de las tablas y funciones, muestra un mensaje si ya existe una oferta de ese proveedor y agrega las tablas a las suscripciones. |
| `src/presupuesto/PresupuestoFrentes.tsx`, `src/ayuda/contenido.tsx` | Actualiza el presupuesto cuando cambian las ofertas y explica cómo cotizar, comparar, elegir y registrar la compra. |
| `docs/03-modelo-de-datos.md`, `docs/04-matriz-de-permisos.md`, `docs/05-flujos.md` | Actualiza el modelo, las pruebas, la matriz de permisos y el flujo de requisiciones. |

## Verificación

- TypeScript 5.9.3, con los proyectos `tsconfig.app.json` y `tsconfig.node.json`, devolvió cero diagnósticos al comprobar la copia con su API. El sandbox denegó la ejecución de Node por terminal, por lo que el comando `npm run typecheck` quedó pendiente.
- `bash -n pruebas/correr_pruebas.sh` y `git diff --check` pasaron. `git apply --check 06-codex-cotizaciones.patch` verificó que el parche aplica a la rama original.
- Quedaron pendientes `npm run db:reset`, `npm run db:pruebas` y `npm run db:tipos`: el sandbox denegó la ejecución de Docker. Los tipos se actualizaron a mano para compilar en la copia y quedan pendientes de regenerarse contra Supabase local.
- El build de producción queda pendiente. La ejecución de Node por terminal fue denegada y la API de Vite desde el REPL falló al cargar la configuración de la PWA.
- Queda pendiente la validación manual con la app y Supabase local. Incluye tres ofertas para una requisición, elección con motivo, OC precargada, permisos de Compras, Gerencia, Admin, Residente y Bodega, exportación del Excel y desplazamiento de la tabla en móvil y con teclado.

El sandbox denegó escritura en las carpetas del repo. La entrega es el parche `06-codex-cotizaciones.patch` en la raíz y contiene este informe.

## Decisiones

- La marca «Más barata» se comparte si varias ofertas completas empatan. Las parciales requieren motivo. La fecha vencida se marca en el comparativo y permite elegir según las mismas reglas de motivo.
- El flete cobrado y el costo estimado de recoger suman al total. El importe guardado de transporte incluido se ignora al calcular el total.
- La OC fija el proveedor de la oferta elegida y permite editar los precios. Una línea que llega sin precio toma el de la oferta, incluso si quedó fuera de la lista enviada a la función. El presupuesto cotizado usa el precio del material sin sumar el transporte a los frentes.
- La exportación conserva el permiso «exportar» y genera una hoja por tipo de información, con la matriz de precios y los totales por proveedor.
- La elección y la compra usan un bloqueo de la requisición. El formulario guarda el encabezado y las líneas de la oferta en la misma transacción.

## Preguntas para el sábado

- ¿Alguien más debe autorizar la elección de Compras?
- ¿Se adjunta el PDF o la foto de la oferta?
- ¿Una oferta vencida debe poder elegirse o solo consultarse?
- Si un material se compra en varias líneas con precios distintos, ¿qué precio debe quedar en el historial de referencia del proveedor?
- Si se edita la oferta elegida, ¿debe pedirse confirmar la elección y el motivo de nuevo?
