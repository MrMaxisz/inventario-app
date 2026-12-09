# Informe de Codex · Brief 07 · Transporte y recepción

Rama `fase-4-recepcion`. El sandbox bloqueó la escritura en `supabase/migrations`, así que trabajé en una copia de la rama y empaqueté la entrega en `07-codex-recepcion-transporte.patch`. El parche incluye este informe. No hice commits ni ejecuté acciones en la nube.

## Archivos cambiados

- Base de datos y datos ficticios. `supabase/migrations/20261208000400_rol_transporte.sql`, `supabase/migrations/20261208000500_recepcion_transporte.sql`, `supabase/seed/01_usuarios_local.sql`, `supabase/seed/02_datos_demo.sql` y `src/lib/database.types.ts`.
- Pruebas. `pruebas/50_pruebas_recepcion.sql` y `pruebas/correr_pruebas.sh`.
- Transporte y permisos. `src/recepcion/PorRecoger.tsx`, `src/recepcion/api.ts`, `src/App.tsx`, `src/layout/ProyectoLayout.tsx` y `src/usuarios/permisos.ts`.
- Recepción y revisión. `src/recepcion/diferencias.ts`, `src/registrar/NuevaEntrada.tsx`, `src/registrar/LineasMaterial.tsx`, `src/registrar/CampoFoto.tsx`, `src/movimientos/DetalleMovimiento.tsx`, `src/movimientos/Movimientos.tsx`, `src/movimientos/usePorRevisar.ts` y `src/proyectos/CerrarProyecto.tsx`.
- Inicio, catálogo y ayuda. `src/inicio/Inicio.tsx`, `src/inicio/LlegoMaterial.tsx`, `src/catalogo/FichaMaterial.tsx`, `src/catalogo/api.ts` y `src/ayuda/contenido.tsx`.
- Utilidades. `src/lib/formato.ts`, `src/lib/fotos.ts` y `src/lib/useCambiosEnVivo.ts`.
- Documentación. `docs/03-modelo-de-datos.md`, `docs/04-matriz-de-permisos.md` y `docs/05-flujos.md`.

## Verificación

- El compilador TypeScript 5.9.3 pasó en la copia mediante su API de compilación de proyectos, con el `tsconfig.json` del repo y las dependencias instaladas.
- Pasó `bash -n pruebas/correr_pruebas.sh` y `git diff --check`. Validé el parche contra la rama original con `git apply --check`.
- El sandbox denegó ejecutar `npm.cmd`, `node.exe` y `docker.exe` desde la terminal. `npm run typecheck` y `npm run build` quedaron bloqueados por ese permiso. El intento de build por la API de Vite tampoco logró cargar la configuración desde la copia.
- Quedaron pendientes `db:reset`, `db:pruebas` y `db:tipos` con Supabase local. Actualicé el contrato TypeScript a partir de la migración para poder verificar la interfaz. Falta contrastarlo con la salida de `db:tipos`. Tampoco pude verificar la interfaz, la subida real de fotos ni los eventos en un navegador conectado a Supabase local.
- Las pruebas SQL agregadas cubren el alcance de Transporte, los estados de recolección, el contrato sin montos, las diferencias y sus cantidades, la revisión por rol, la consulta del residente, la auditoría y la publicación de las tablas.

## Decisiones

- Los miembros pueden leer las recolecciones de su proyecto, incluido Solo lectura. La pantalla «Por recoger» queda limitada a los roles que indica el brief.
- Transporte recibe eventos de recolección y consulta de nuevo los pendientes cada 15 segundos mientras la pantalla está activa. Sus fotos se suben al mismo bucket privado, en la subcarpeta `<proyecto>/recolecciones/…`, con la compresión de comprobantes y el control por proyecto.
- Si la OC carece de una cotización elegida, la lista indica que falta confirmar quién hace el traslado. Con transporte incluido o cobrado, muestra que entrega el proveedor.
- La recolección guarda quién retiró y cuándo. La entrada de Bodega actualiza el pendiente y la disponibilidad. Los avisos de revisión y de llegada aparecen en la app. «Llegó material» muestra entradas vigentes de siete días para las requisiciones creadas por el residente, incluido el pendiente de renglones que todavía no han llegado.
- Una diferencia reportada manualmente conserva el tipo escogido. La recepción conserva las reglas de stock existentes, incluidas las cantidades positivas. La descripción del proveedor sale de la fila más reciente de ese proveedor y material, ordenada por fecha de precio.
- El seed local incluye una cuenta ficticia de Transporte en DEMO-A. La OC ficticia de luminarias tiene una cotización elegida con recolección y una descripción de ejemplo en el proveedor.

## Preguntas para el sábado

- ¿Qué evento confirma que se completó la descarga de un nivel?
- ¿Transporte necesita ver la dirección del proveedor además del teléfono y el contacto?
- ¿Cómo se debe registrar un renglón con entrega de cero unidades, o material dañado que Bodega rechaza en el momento?
